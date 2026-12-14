import { Type } from "@google/genai";
import { CAREER_PROFILES } from "../src/data/careerProfiles.ts";
import {
  findVerifiedResourcesForSkills,
  VERIFIED_LEARNING_RESOURCES,
  VERIFIED_RESOURCE_MAP,
} from "../src/data/learningResources.ts";
import {
  buildDeterministicRoadmap,
  type DeterministicRoadmapDraft,
} from "../src/lib/roadmapGenerator.ts";
import type {
  CareerProfile,
  LearningPreferences,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapSkillGapSummary,
  RoadmapStage,
  StudentAssessment,
  StudentProfile,
} from "../src/types/domain.ts";
import {
  classifyGeminiError,
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  withGeminiTimeout,
} from "./gemini.ts";

export class RoadmapGenerateError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "RoadmapGenerateError";
    this.statusCode = statusCode;
  }
}

export interface RoadmapGenerateRequest {
  student: {
    id: string;
    fullName: string;
    academicLevel: StudentProfile["academicLevel"];
    majorOrTrack?: string;
    targetGoal?: string;
    careerInterests?: string[];
  };
  careerId: string;
  preferences: LearningPreferences;
  skillGapSummary: RoadmapSkillGapSummary;
  latestAssessmentSummary?: {
    assessmentDate: string;
    studyHoursPerWeek: number;
    academicPerformanceIndicator: number;
    riskLevel: string;
  } | null;
  preferDeterministic?: boolean;
}

export interface RoadmapGenerateResult {
  roadmap: DeterministicRoadmapDraft;
  generationMode: "gemini" | "deterministic";
  modelUsed: string;
  fallbackReason?: string;
}

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function clampStrArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const cleaned = clampStr(item, maxLen);
    if (cleaned) {
      out.push(cleaned);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

const ROADMAP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    stages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          stageNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          focusSummary: { type: Type.STRING },
          skillsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatedWeeks: { type: Type.INTEGER },
          completionCriteria: { type: Type.STRING },
        },
        required: [
          "id",
          "stageNumber",
          "title",
          "focusSummary",
          "skillsCovered",
          "estimatedWeeks",
          "completionCriteria",
        ],
      },
    },
    milestones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          stageId: { type: Type.STRING },
          weekLabel: { type: Type.STRING },
          title: { type: Type.STRING },
          objective: { type: Type.STRING },
          skillsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
          practicalExercises: { type: Type.ARRAY, items: { type: Type.STRING } },
          miniProject: { type: Type.STRING },
          completionCriteria: { type: Type.STRING },
          prerequisites: { type: Type.ARRAY, items: { type: Type.STRING } },
          estimatedHours: { type: Type.INTEGER },
          resourceIds: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          "id",
          "stageId",
          "weekLabel",
          "title",
          "objective",
          "skillsCovered",
          "practicalExercises",
          "miniProject",
          "completionCriteria",
          "prerequisites",
          "estimatedHours",
          "resourceIds",
        ],
      },
    },
    portfolioCapstone: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        deliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
        evaluationCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
        skillsApplied: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: [
        "title",
        "description",
        "deliverables",
        "evaluationCriteria",
        "skillsApplied",
      ],
    },
  },
  required: ["title", "stages", "milestones", "portfolioCapstone"],
};

function sanitizeGeminiRoadmap(
  raw: Record<string, unknown>,
  career: CareerProfile,
  preferences: LearningPreferences,
  fallback: DeterministicRoadmapDraft
): DeterministicRoadmapDraft | null {
  const rawStages = Array.isArray(raw.stages) ? raw.stages : [];
  const rawMilestones = Array.isArray(raw.milestones) ? raw.milestones : [];

  if (rawStages.length < 3 || rawMilestones.length < 5) {
    return null;
  }

  const stages: RoadmapStage[] = [];
  const validStageIds = new Set<string>();

  for (let i = 0; i < Math.min(5, rawStages.length); i++) {
    const item = rawStages[i] as Record<string, unknown>;
    if (!item || typeof item !== "object") continue;
    const id = clampStr(item.id, 30) || `stage-${i + 1}`;
    const title = clampStr(item.title, 100);
    const focusSummary = clampStr(item.focusSummary, 400);
    if (!title || !focusSummary) continue;

    validStageIds.add(id);
    stages.push({
      id,
      stageNumber: i + 1,
      title,
      focusSummary,
      skillsCovered: clampStrArray(item.skillsCovered, 8, 60),
      estimatedWeeks: Math.min(20, Math.max(1, Math.round(Number(item.estimatedWeeks) || 2))),
      completionCriteria:
        clampStr(item.completionCriteria, 260) ||
        `Complete all milestones and deliverables for ${title}.`,
    });
  }

  if (stages.length < 3) return null;

  const milestones: RoadmapMilestone[] = [];
  const collectedResourceIds = new Set<string>();
  const usedMilestoneIds = new Set<string>();

  for (let i = 0; i < Math.min(18, rawMilestones.length); i++) {
    const item = rawMilestones[i] as Record<string, unknown>;
    if (!item || typeof item !== "object") continue;

    const rawStageId = clampStr(item.stageId, 30);
    const stageId = validStageIds.has(rawStageId)
      ? rawStageId
      : stages[Math.min(stages.length - 1, Math.floor((i / rawMilestones.length) * stages.length))].id;

    const title = clampStr(item.title, 140);
    const objective = clampStr(item.objective, 360);
    if (!title || !objective) continue;

    const skillsCovered = clampStrArray(item.skillsCovered, 8, 60);
    const requestedIds = clampStrArray(item.resourceIds, 5, 60);
    const verifiedIds = requestedIds.filter((id) => Boolean(VERIFIED_RESOURCE_MAP[id]));

    const finalResourceIds =
      verifiedIds.length > 0
        ? verifiedIds
        : findVerifiedResourcesForSkills(skillsCovered).matched.slice(0, 3).map((r) => r.id);

    finalResourceIds.forEach((id) => collectedResourceIds.add(id));

    const estimatedHours = Math.min(
      60,
      Math.max(2, Math.round(Number(item.estimatedHours) || 6))
    );

    const candidateId = clampStr(item.id, 30) || `ms-${i + 1}`;
    const milestoneId = usedMilestoneIds.has(candidateId) ? `ms-${i + 1}` : candidateId;
    usedMilestoneIds.add(milestoneId);

    milestones.push({
      id: milestoneId,
      stageId,
      weekLabel: clampStr(item.weekLabel, 40) || `Milestone ${i + 1}`,
      title,
      objective,
      skillsCovered:
        skillsCovered.length > 0 ? skillsCovered : [career.requiredTechnicalSkills[0] ?? career.title],
      practicalExercises: clampStrArray(item.practicalExercises, 5, 220),
      miniProject:
        clampStr(item.miniProject, 280) ||
        `Implement a focused hands-on exercise applying ${skillsCovered[0] ?? career.title}.`,
      completionCriteria:
        clampStr(item.completionCriteria, 260) ||
        "Verify working code and commit clean documentation.",
      prerequisites: clampStrArray(item.prerequisites, 4, 160),
      estimatedHours,
      resourceIds: finalResourceIds,
      status: "not_started",
      notes: "",
      completedAtMs: null,
    });
  }

  if (milestones.length < 5) return null;

  const rawCap =
    raw.portfolioCapstone && typeof raw.portfolioCapstone === "object"
      ? (raw.portfolioCapstone as Record<string, unknown>)
      : null;

  const portfolioCapstone: RoadmapPortfolioCapstone =
    rawCap && clampStr(rawCap.title, 180) && clampStr(rawCap.description, 1200)
      ? {
          title: clampStr(rawCap.title, 180),
          description: clampStr(rawCap.description, 1200),
          deliverables: clampStrArray(rawCap.deliverables, 8, 220),
          evaluationCriteria: clampStrArray(rawCap.evaluationCriteria, 8, 220),
          skillsApplied: clampStrArray(rawCap.skillsApplied, 12, 60),
        }
      : fallback.portfolioCapstone;

  if (portfolioCapstone.deliverables.length === 0) {
    portfolioCapstone.deliverables = fallback.portfolioCapstone.deliverables;
  }
  if (portfolioCapstone.evaluationCriteria.length === 0) {
    portfolioCapstone.evaluationCriteria = fallback.portfolioCapstone.evaluationCriteria;
  }
  if (portfolioCapstone.skillsApplied.length === 0) {
    portfolioCapstone.skillsApplied = fallback.portfolioCapstone.skillsApplied;
  }

  const safeWeeklyHours = Math.max(1, preferences.weeklyHours);
  const maxRuleHours = Math.min(2000, safeWeeklyHours * 104);
  const rawTotalHours = milestones.reduce((sum, m) => sum + m.estimatedHours, 0);

  if (rawTotalHours > maxRuleHours && rawTotalHours > 0) {
    const scale = maxRuleHours / rawTotalHours;
    for (const ms of milestones) {
      ms.estimatedHours = Math.max(1, Math.floor(ms.estimatedHours * scale));
    }
  }

  for (const stage of stages) {
    const stageMilestones = milestones.filter((m) => m.stageId === stage.id);
    if (stageMilestones.length > 0) {
      const stageHours = stageMilestones.reduce((sum, m) => sum + m.estimatedHours, 0);
      stage.estimatedWeeks = Math.min(
        52,
        Math.max(1, Math.ceil(stageHours / safeWeeklyHours))
      );
    }
  }

  const totalEstimatedHours = milestones.reduce((sum, m) => sum + m.estimatedHours, 0);
  const totalEstimatedWeeks = Math.min(
    104,
    Math.max(1, Math.ceil(totalEstimatedHours / safeWeeklyHours))
  );

  return {
    title:
      clampStr(raw.title, 180) ||
      `${career.title} Personalized Roadmap (${preferences.learningLevel})`,
    stages,
    milestones,
    resourceIds: Array.from(collectedResourceIds).slice(0, 30),
    portfolioCapstone,
    totalEstimatedWeeks,
    totalEstimatedHours,
  };
}

export async function generatePersonalizedRoadmap(
  payload: RoadmapGenerateRequest
): Promise<RoadmapGenerateResult> {
  if (!payload || !payload.student || !payload.careerId || !payload.preferences || !payload.skillGapSummary) {
    throw new RoadmapGenerateError(
      "Student context, target careerId, learning preferences, and skill gap summary are required.",
      400
    );
  }

  const career = CAREER_PROFILES.find((c) => c.id === payload.careerId);
  if (!career) {
    throw new RoadmapGenerateError(`Unknown career profile ID: ${payload.careerId}`, 400);
  }

  const normalizedPrefs: LearningPreferences = {
    learningLevel:
      payload.preferences.learningLevel === "Intermediate" ||
      payload.preferences.learningLevel === "Advanced"
        ? payload.preferences.learningLevel
        : "Beginner",
    weeklyHours: Math.min(80, Math.max(1, Math.round(Number(payload.preferences.weeklyHours) || 10))),
    targetWeeks: Math.min(52, Math.max(2, Math.round(Number(payload.preferences.targetWeeks) || 12))),
    learningPreference:
      payload.preferences.learningPreference === "documentation" ||
      payload.preferences.learningPreference === "video" ||
      payload.preferences.learningPreference === "hands_on"
        ? payload.preferences.learningPreference
        : "mixed",
    preferredCareerId: career.id,
  };

  const fakeStudentForFallback = {
    id: payload.student.id,
    ownerId: "",
    fullName: clampStr(payload.student.fullName, 120) || "Student",
    academicLevel: payload.student.academicLevel,
    majorOrTrack: payload.student.majorOrTrack,
    targetGoal: payload.student.targetGoal,
    careerInterests: payload.student.careerInterests,
    status: "active",
  } as StudentProfile;

  const fakeAssessment = payload.latestAssessmentSummary
    ? ({
        studyHoursPerWeek: payload.latestAssessmentSummary.studyHoursPerWeek,
      } as StudentAssessment)
    : null;

  const deterministicFallback = buildDeterministicRoadmap({
    student: fakeStudentForFallback,
    career,
    skillGapSummary: payload.skillGapSummary,
    preferences: normalizedPrefs,
    latestAssessment: fakeAssessment,
  });

  if (payload.preferDeterministic || !isGeminiConfigured()) {
    return {
      roadmap: deterministicFallback,
      generationMode: "deterministic",
      modelUsed: "deterministic-engine",
      fallbackReason: !isGeminiConfigured()
        ? "Gemini API key is not configured on the server; used deterministic skill-gap roadmap."
        : undefined,
    };
  }

  const allowedCatalogPromptList = VERIFIED_LEARNING_RESOURCES.map((res) => ({
    id: res.id,
    title: res.title,
    provider: res.provider,
    primarySkill: res.primarySkill,
    skillTags: res.skillTags,
    resourceType: res.resourceType,
    difficultyLevel: res.difficultyLevel,
  }));

  const systemInstruction = [
    "You are a senior technical curriculum architect for PathForge AI.",
    "Design a realistic, progressive, 5-stage Personalized Learning Roadmap strictly grounded in the student's actual skill gaps and chosen career profile.",
    "STRICT RULES:",
    "1. Use progressive stages: Stage 1 Foundations, Stage 2 Core Technical Skills, Stage 3 Applied Development, Stage 4 Advanced Concepts, Stage 5 Portfolio Project & Evaluation.",
    "2. Include 2 milestones per stage (10 milestones total, ~10-12 max) tailored to the student's missing skills and weekly hour budget.",
    "3. Do NOT assume the student already knows any skill unless it appears in existingTechnicalSkills.",
    "4. NEVER invent completed courses, qualifications, or unverified skills.",
    "5. NEVER invent URLs or external resource titles. For each milestone's resourceIds array, ONLY select matching string IDs from the provided VERIFIED_CATALOGUE list (or [] if no resource in the catalogue fits).",
    "6. NEVER promise employment, job placement, or salary outcomes.",
    "7. Adapt exercises and the final portfolioCapstone realistically to the student's learningLevel and learningPreference.",
  ].join("\n");

  const promptPayload = {
    student: {
      fullName: clampStr(payload.student.fullName, 120),
      academicLevel: payload.student.academicLevel,
      majorOrTrack: clampStr(payload.student.majorOrTrack, 120),
      targetGoal: clampStr(payload.student.targetGoal, 240),
      careerInterests: clampStrArray(payload.student.careerInterests, 12, 60),
    },
    targetCareer: {
      id: career.id,
      title: career.title,
      shortDescription: career.shortDescription,
      requiredTechnicalSkills: career.requiredTechnicalSkills,
      importantOptionalSkills: career.importantOptionalSkills,
      relevantSoftSkills: career.relevantSoftSkills,
      beginnerLearningPriorities: career.beginnerLearningPriorities,
    },
    skillGaps: {
      existingTechnicalSkills: payload.skillGapSummary.existingTechnicalSkills.slice(0, 40),
      existingSoftSkills: payload.skillGapSummary.existingSoftSkills.slice(0, 20),
      missingRequiredSkills: payload.skillGapSummary.missingRequiredSkills.slice(0, 20),
      missingOptionalSkills: payload.skillGapSummary.missingOptionalSkills.slice(0, 20),
      dataSourcesSummary: payload.skillGapSummary.dataSourcesSummary,
    },
    latestAssessmentSummary: payload.latestAssessmentSummary ?? null,
    learningPreferences: normalizedPrefs,
    VERIFIED_CATALOGUE: allowedCatalogPromptList,
  };

  try {
    const ai = getGeminiClient();
    const response = await withGeminiTimeout(
      ai.models.generateContent({
        model: DEFAULT_GEMINI_MODEL,
        contents: `Generate a personalized 5-stage learning roadmap JSON using ONLY the supplied student profile, skill gaps, and VERIFIED_CATALOGUE resource IDs:\n${JSON.stringify(
          promptPayload,
          null,
          2
        )}`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: ROADMAP_SCHEMA,
        },
      }),
      "generating your personalized roadmap"
    );

    const rawText = (response.text ?? "").trim();
    if (!rawText) {
      throw new Error("Gemini returned an empty response.");
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Gemini returned an unexpected JSON structure.");
    }

    const sanitized = sanitizeGeminiRoadmap(parsed, career, normalizedPrefs, deterministicFallback);
    if (!sanitized) {
      throw new Error("Gemini roadmap missed required stages or milestones.");
    }

    return {
      roadmap: sanitized,
      generationMode: "gemini",
      modelUsed: DEFAULT_GEMINI_MODEL,
    };
  } catch (err) {
    const classified = classifyGeminiError(err, "generating your personalized roadmap");
    console.warn("Gemini roadmap fallback activated:", classified.message);
    return {
      roadmap: deterministicFallback,
      generationMode: "deterministic",
      modelUsed: "deterministic-fallback",
      fallbackReason: `${classified.message} Generated deterministic skill-gap roadmap using curated resources.`,
    };
  }
}

import { findVerifiedResourcesForSkills } from "../data/learningResources";
import type {
  CareerProfile,
  LearningPreferences,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapProgressSummary,
  RoadmapSkillGapSummary,
  RoadmapStage,
  StudentAssessment,
  StudentProfile,
  StudentResumeAnalysis,
} from "../types/domain";
import { canonicalizeTechnicalSkill } from "./careerMatcher";
import { evaluateAcademicPerformance } from "./performanceCalculator";

export const DEFAULT_LEARNING_PREFERENCES: LearningPreferences = {
  learningLevel: "Beginner",
  weeklyHours: 10,
  targetWeeks: 12,
  learningPreference: "mixed",
};

export function computeRoadmapProgress(
  milestones: RoadmapMilestone[],
  weeklyHours: number
): RoadmapProgressSummary {
  const totalMilestones = milestones.length;
  let completedMilestones = 0;
  let inProgressMilestones = 0;
  let remainingHoursFloat = 0;
  const completedSkillSet = new Set<string>();

  for (const milestone of milestones) {
    if (milestone.status === "completed") {
      completedMilestones += 1;
      for (const skill of milestone.skillsCovered) {
        if (skill.trim()) completedSkillSet.add(skill.trim());
      }
    } else if (milestone.status === "in_progress") {
      inProgressMilestones += 1;
      remainingHoursFloat += milestone.estimatedHours * 0.5;
    } else {
      remainingHoursFloat += milestone.estimatedHours;
    }
  }

  const remainingMilestones = Math.max(0, totalMilestones - completedMilestones);
  const completionPercentage =
    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;
  const remainingHours = Math.max(0, Math.round(remainingHoursFloat));
  const safeHoursPerWeek = Math.max(1, Number(weeklyHours) || 1);
  const remainingWeeks =
    remainingHours === 0 ? 0 : Math.max(1, Math.ceil(remainingHours / safeHoursPerWeek));

  return {
    totalMilestones,
    completedMilestones,
    inProgressMilestones,
    remainingMilestones,
    completionPercentage,
    completedSkills: Array.from(completedSkillSet).slice(0, 50),
    remainingHours,
    remainingWeeks,
  };
}

export interface MilestonePrerequisiteState {
  unlocked: boolean;
  blockingMilestoneId: string | null;
  blockingPrerequisiteLabel: string | null;
}

export function computeMilestonePrerequisiteInfo(
  stages: RoadmapStage[],
  milestones: RoadmapMilestone[]
): Record<string, MilestonePrerequisiteState> {
  const orderedStages = [...stages].sort((a, b) => a.stageNumber - b.stageNumber);
  const orderedMilestones: RoadmapMilestone[] = [];
  const seenIds = new Set<string>();

  for (const stage of orderedStages) {
    for (const ms of milestones) {
      if (ms.stageId === stage.id && !seenIds.has(ms.id)) {
        seenIds.add(ms.id);
        orderedMilestones.push(ms);
      }
    }
  }
  for (const ms of milestones) {
    if (!seenIds.has(ms.id)) {
      seenIds.add(ms.id);
      orderedMilestones.push(ms);
    }
  }

  const stageNumberById = new Map<string, number>();
  for (const stage of orderedStages) {
    stageNumberById.set(stage.id, stage.stageNumber);
  }

  const result: Record<string, MilestonePrerequisiteState> = {};

  for (let i = 0; i < orderedMilestones.length; i++) {
    const current = orderedMilestones[i];
    const currentStageNum = stageNumberById.get(current.stageId) ?? 1;

    // A milestone is unlocked once all earlier milestones in preceding stages
    // AND the immediately preceding milestone within the same stage are completed.
    const blockingPrev = orderedMilestones.slice(0, i).find((prev) => {
      const prevStageNum = stageNumberById.get(prev.stageId) ?? 1;
      if (prevStageNum < currentStageNum) {
        return prev.status !== "completed";
      }
      return prev.stageId === current.stageId && prev.status !== "completed";
    });

    if (blockingPrev) {
      result[current.id] = {
        unlocked: false,
        blockingMilestoneId: blockingPrev.id,
        blockingPrerequisiteLabel: blockingPrev.title,
      };
    } else {
      result[current.id] = {
        unlocked: true,
        blockingMilestoneId: null,
        blockingPrerequisiteLabel: null,
      };
    }
  }

  return result;
}

export function getNextActionableMilestone(
  stages: RoadmapStage[],
  milestones: RoadmapMilestone[]
): RoadmapMilestone | null {
  const prereqs = computeMilestonePrerequisiteInfo(stages, milestones);
  return (
    milestones.find((m) => m.status === "in_progress") ??
    milestones.find((m) => m.status === "not_started" && (prereqs[m.id]?.unlocked ?? true)) ??
    milestones.find((m) => m.status === "not_started") ??
    null
  );
}

export function computeSkillGapsForCareer(params: {
  student: StudentProfile;
  career: CareerProfile;
  latestResume: StudentResumeAnalysis | null;
  latestAssessment: StudentAssessment | null;
  compatibilityScore: number | null;
}): RoadmapSkillGapSummary {
  const { student, career, latestResume, latestAssessment, compatibilityScore } = params;

  const existingTechnicalSkills = (latestResume?.technicalSkills ?? [])
    .map((s) => (typeof s?.name === "string" ? s.name.trim() : ""))
    .filter(Boolean)
    .slice(0, 50);
  const existingSoftSkills = (latestResume?.softSkills ?? [])
    .map((s) => (typeof s?.name === "string" ? s.name.trim() : ""))
    .filter(Boolean)
    .slice(0, 30);

  const canonicalOwned = new Set(existingTechnicalSkills.map(canonicalizeTechnicalSkill));

  const missingRequiredSkills = career.requiredTechnicalSkills.filter(
    (skill) => !canonicalOwned.has(canonicalizeTechnicalSkill(skill))
  );
  const missingOptionalSkills = career.importantOptionalSkills.filter(
    (skill) => !canonicalOwned.has(canonicalizeTechnicalSkill(skill))
  );

  const sources: string[] = [];
  if (latestResume) {
    sources.push(
      `Resume (${latestResume.fileName}: ${existingTechnicalSkills.length} technical, ${existingSoftSkills.length} soft skills)`
    );
  } else {
    sources.push("No resume uploaded (all core career skills treated as unverified gaps)");
  }

  if (latestAssessment) {
    const perf = evaluateAcademicPerformance(latestAssessment);
    sources.push(
      `Assessment (${latestAssessment.assessmentDate}: API ${perf.academicPerformanceIndicator}/100, ${perf.riskLevel})`
    );
  } else {
    sources.push("No academic assessment recorded");
  }

  if (student.majorOrTrack || student.targetGoal) {
    sources.push(
      `Profile (${[student.academicLevel, student.majorOrTrack, student.targetGoal]
        .filter(Boolean)
        .join(" · ")})`
    );
  }

  return {
    existingTechnicalSkills,
    existingSoftSkills,
    missingRequiredSkills,
    missingOptionalSkills,
    compatibilityScore,
    dataSourcesSummary: sources.join(" | ").slice(0, 500),
  };
}

function formatModalityHint(pref: LearningPreferences["learningPreference"]): string {
  switch (pref) {
    case "documentation":
      return "Read the linked official reference docs thoroughly and annotate key APIs.";
    case "video":
      return "Pair guided interactive modules with short structured walkthrough notes.";
    case "hands_on":
      return "Prioritize coding exercises and small incremental builds over passive reading.";
    default:
      return "Combine concise documentation review with hands-on implementation exercises.";
  }
}

export interface DeterministicRoadmapDraft {
  title: string;
  stages: RoadmapStage[];
  milestones: RoadmapMilestone[];
  resourceIds: string[];
  portfolioCapstone: RoadmapPortfolioCapstone;
  totalEstimatedWeeks: number;
  totalEstimatedHours: number;
}

export function buildDeterministicRoadmap(params: {
  student: StudentProfile;
  career: CareerProfile;
  skillGapSummary: RoadmapSkillGapSummary;
  preferences: LearningPreferences;
  latestAssessment: StudentAssessment | null;
}): DeterministicRoadmapDraft {
  const { student, career, skillGapSummary, preferences, latestAssessment } = params;
  const totalBudgetHours = Math.max(
    12,
    Math.round(preferences.weeklyHours * preferences.targetWeeks)
  );
  const modalityHint = formatModalityHint(preferences.learningPreference);

  const requiredGaps = [...skillGapSummary.missingRequiredSkills];
  const optionalGaps = [...skillGapSummary.missingOptionalSkills];

  const stage1Skills =
    requiredGaps.length > 0
      ? requiredGaps.slice(0, 2)
      : career.requiredTechnicalSkills.slice(0, 2);
  const stage2Skills =
    requiredGaps.length > 2
      ? requiredGaps.slice(2, 5)
      : requiredGaps.length > 0
        ? requiredGaps
        : career.requiredTechnicalSkills.slice(2, 4);
  const stage3Skills =
    requiredGaps.length > 5
      ? requiredGaps.slice(5)
      : optionalGaps.length > 0
        ? optionalGaps.slice(0, 2)
        : career.requiredTechnicalSkills.slice(0, 3);
  const stage4Skills =
    optionalGaps.length > 2
      ? optionalGaps.slice(2, 5)
      : optionalGaps.length > 0
        ? optionalGaps
        : career.importantOptionalSkills.slice(0, 3);

  const assessPaceNote = latestAssessment
    ? ` Calibrated against ${latestAssessment.studyHoursPerWeek} hrs/week logged study cadence.`
    : "";

  const stageSpecs: Array<{
    id: string;
    stageNumber: number;
    title: string;
    focusSummary: string;
    skillsCovered: string[];
    share: number;
    completionCriteria: string;
  }> = [
    {
      id: "stage-1",
      stageNumber: 1,
      title: "Foundations",
      focusSummary:
        requiredGaps.length > 0
          ? `Establish core prerequisites and close entry-level gaps (${stage1Skills.join(", ")}). ${modalityHint}${assessPaceNote}`
          : `Consolidate verified fundamentals (${stage1Skills.join(", ")}) at ${preferences.learningLevel} depth before tackling applied builds.`,
      skillsCovered: stage1Skills,
      share: 0.18,
      completionCriteria: `Demonstrate working familiarity with ${stage1Skills.join(" and ")} through completed drills.`,
    },
    {
      id: "stage-2",
      stageNumber: 2,
      title: "Core Technical Skills",
      focusSummary: `Build fluency across primary ${career.title} workflow pillars: ${stage2Skills.join(", ")}. ${modalityHint}`,
      skillsCovered: stage2Skills,
      share: 0.25,
      completionCriteria: `Complete core implementation tasks using ${stage2Skills.join(", ")} cleanly without unresolved errors.`,
    },
    {
      id: "stage-3",
      stageNumber: 3,
      title: "Applied Development",
      focusSummary: `Connect core competencies with ${stage3Skills.join(", ")} in realistic end-to-end feature slices.`,
      skillsCovered: stage3Skills,
      share: 0.22,
      completionCriteria: `Deliver an integrated multi-component mini project with clean version control and test verification.`,
    },
    {
      id: "stage-4",
      stageNumber: 4,
      title: "Advanced Concepts",
      focusSummary: `Expand readiness with high-leverage supporting capabilities (${stage4Skills.join(", ")}) and production habits.`,
      skillsCovered: stage4Skills,
      share: 0.15,
      completionCriteria: `Apply reliability, validation, or deployment practices across ${stage4Skills.join(", ")}.`,
    },
    {
      id: "stage-5",
      stageNumber: 5,
      title: "Portfolio Project & Evaluation",
      focusSummary: `Synthesize verified strengths and newly acquired skills into a documented ${career.title} portfolio project.`,
      skillsCovered: Array.from(
        new Set([...career.requiredTechnicalSkills.slice(0, 4), ...stage4Skills.slice(0, 2)])
      ),
      share: 0.2,
      completionCriteria:
        "Publish working repository, reproducible setup guide, validation checks, and reflection on trade-offs.",
    },
  ];

  let weekCursor = 1;
  const stages: RoadmapStage[] = [];
  const milestones: RoadmapMilestone[] = [];
  const collectedResourceIds = new Set<string>();

  const safeWeeklyHours = Math.max(1, preferences.weeklyHours);
  for (const spec of stageSpecs) {
    const stageHours = Math.max(4, Math.round(totalBudgetHours * spec.share));
    const roundedWeeks = Math.min(
      52,
      Math.max(1, Math.round(stageHours / safeWeeklyHours))
    );

    stages.push({
      id: spec.id,
      stageNumber: spec.stageNumber,
      title: spec.title,
      focusSummary: spec.focusSummary.slice(0, 400),
      skillsCovered: spec.skillsCovered,
      estimatedWeeks: roundedWeeks,
      completionCriteria: spec.completionCriteria,
    });

    const stageRes = findVerifiedResourcesForSkills(spec.skillsCovered);
    const stageResIds = stageRes.matched.slice(0, 3).map((r) => r.id);
    stageResIds.forEach((id) => collectedResourceIds.add(id));

    const firstStart = weekCursor;
    const firstEnd = firstStart + Math.max(0, roundedWeeks - 1);
    const weekLabel =
      firstStart === firstEnd ? `Week ${firstStart}` : `Weeks ${firstStart}–${firstEnd}`;
    weekCursor = firstEnd + 1;

    if (spec.stageNumber <= 4) {
      const primaryHalfHours = Math.max(3, Math.round(stageHours * 0.55));
      const practiceHalfHours = Math.max(2, stageHours - primaryHalfHours);

      const skillLabel = spec.skillsCovered.join(", ");
      const prevStagePrereq =
        spec.stageNumber === 1
          ? student.majorOrTrack
            ? [`Active academic background (${student.majorOrTrack})`]
            : ["Basic computer literacy and workspace setup"]
          : [`Complete Stage ${spec.stageNumber - 1} milestones`];

      milestones.push({
        id: `ms-${spec.stageNumber}-1`,
        stageId: spec.id,
        weekLabel,
        title: `${spec.title}: Conceptual Mastery (${spec.skillsCovered[0] ?? career.title})`,
        objective: `Close documented skill gap in ${skillLabel} and understand where it fits inside real ${career.title} workflows.`,
        skillsCovered: spec.skillsCovered,
        practicalExercises: [
          `Work through official examples covering ${skillLabel} without copy-pasting blindly.`,
          `Write a concise cheat-sheet documenting core syntax, common failure modes, and debugging steps.`,
        ],
        miniProject: `Build a focused sandbox exercise demonstrating ${spec.skillsCovered[0] ?? career.title} on clean sample inputs.`,
        completionCriteria: spec.completionCriteria,
        prerequisites: prevStagePrereq,
        estimatedHours: primaryHalfHours,
        resourceIds: stageResIds,
        status: "not_started",
        notes: "",
        completedAtMs: null,
      });

      milestones.push({
        id: `ms-${spec.stageNumber}-2`,
        stageId: spec.id,
        weekLabel,
        title: `${spec.title}: Applied Practice & Verification`,
        objective: `Reinforce ${skillLabel} through structured implementation, edge-case testing, and Git versioned commits.`,
        skillsCovered: spec.skillsCovered,
        practicalExercises: [
          `Refactor your Stage ${spec.stageNumber} sandbox into clean, modular files with explicit input validation.`,
          `Test at least 3 invalid or edge-case inputs and verify graceful error handling.`,
        ],
        miniProject:
          career.suggestedNextSteps[spec.stageNumber - 1] ??
          `Extend your working prototype with ${spec.skillsCovered.slice(-1)[0] ?? career.title} integration.`,
        completionCriteria: `All Stage ${spec.stageNumber} exercises committed cleanly with a short verification checklist.`,
        prerequisites: [`${spec.title}: Conceptual Mastery`],
        estimatedHours: practiceHalfHours,
        resourceIds: stageResIds,
        status: "not_started",
        notes: "",
        completedAtMs: null,
      });
    } else {
      const capstoneBuildHours = Math.max(4, Math.round(stageHours * 0.65));
      const capstoneEvalHours = Math.max(2, stageHours - capstoneBuildHours);

      milestones.push({
        id: "ms-5-1",
        stageId: "stage-5",
        weekLabel,
        title: `Capstone Build: End-to-End ${career.title} Portfolio Project`,
        objective: `Integrate verified skills (${skillGapSummary.existingTechnicalSkills.slice(0, 3).join(", ") || "core foundations"}) with newly practiced gaps (${missingOrCoreLabel(requiredGaps, optionalGaps)}) in one cohesive deliverable.`,
        skillsCovered: spec.skillsCovered,
        practicalExercises: [
          "Define clear scope, data flow, and acceptance checks before coding.",
          "Implement core functionality cleanly using reproducible dependencies and structured error states.",
        ],
        miniProject:
          career.suggestedNextSteps[0] ??
          `Complete and document a production-style ${career.title} capstone project.`,
        completionCriteria:
          "Working end-to-end project running reliably with documented setup instructions.",
        prerequisites: ["Complete Stages 1–4 core milestones"],
        estimatedHours: capstoneBuildHours,
        resourceIds: stageResIds,
        status: "not_started",
        notes: "",
        completedAtMs: null,
      });

      milestones.push({
        id: "ms-5-2",
        stageId: "stage-5",
        weekLabel,
        title: "Portfolio Evaluation, Testing & Readiness Review",
        objective: `Audit project quality, write automated checks or evaluation metrics, and articulate architectural trade-offs.`,
        skillsCovered: spec.skillsCovered.slice(0, 3),
        practicalExercises: [
          "Write README documentation covering architecture choices, limitations, and verification commands.",
          "Conduct a self-audit against every required skill in the target career profile.",
        ],
        miniProject:
          career.suggestedNextSteps[1] ??
          "Publish clean repository overview and self-evaluation report.",
        completionCriteria:
          "Public/shareable README, passing verification tests, and documented next learning steps.",
        prerequisites: ["Capstone Build milestone completed"],
        estimatedHours: capstoneEvalHours,
        resourceIds: stageResIds,
        status: "not_started",
        notes: "",
        completedAtMs: null,
      });
    }
  }

  for (const stage of stages) {
    const stageMilestones = milestones.filter((m) => m.stageId === stage.id);
    if (stageMilestones.length > 0) {
      const actualStageHours = stageMilestones.reduce((acc, m) => acc + m.estimatedHours, 0);
      stage.estimatedWeeks = Math.min(
        52,
        Math.max(1, Math.ceil(actualStageHours / safeWeeklyHours))
      );
    }
  }

  const totalEstimatedHours = milestones.reduce((acc, m) => acc + m.estimatedHours, 0);
  const totalEstimatedWeeks = Math.min(
    104,
    Math.max(1, Math.ceil(totalEstimatedHours / safeWeeklyHours))
  );

  const portfolioCapstone: RoadmapPortfolioCapstone = {
    title: `${career.title} Readiness Capstone`,
    description: `An integrated, portfolio-grade ${career.title} project designed for ${student.fullName} (${preferences.learningLevel} track) combining existing strengths with missing required skills (${missingOrCoreLabel(requiredGaps, optionalGaps)}).`,
    deliverables: [
      `Clean source repository demonstrating ${career.requiredTechnicalSkills.slice(0, 4).join(", ")}`,
      "Reproducible setup instructions and environment configuration (.env.example)",
      "Automated test/evaluation suite or documented validation checks",
      "Technical README explaining design choices, limitations, and measurable test results",
    ],
    evaluationCriteria: [
      "Core functional flows run cleanly without unhandled errors",
      "Demonstrates applied mastery of previously missing required career skills",
      "Code structure, validation, and documentation follow professional standards",
    ],
    skillsApplied: Array.from(
      new Set([...career.requiredTechnicalSkills.slice(0, 5), ...optionalGaps.slice(0, 2)])
    ),
  };

  return {
    title: `${career.title} Personalized Roadmap (${preferences.learningLevel})`,
    stages,
    milestones,
    resourceIds: Array.from(collectedResourceIds),
    portfolioCapstone,
    totalEstimatedWeeks,
    totalEstimatedHours,
  };
}

function missingOrCoreLabel(requiredGaps: string[], optionalGaps: string[]): string {
  const combined = [...requiredGaps, ...optionalGaps];
  if (combined.length > 0) {
    return combined.slice(0, 4).join(", ");
  }
  return "applied architecture & portfolio depth";
}

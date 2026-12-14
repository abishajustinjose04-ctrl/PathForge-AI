import { Type } from "@google/genai";
import {
  classifyGeminiError,
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  withGeminiTimeout,
} from "./gemini.ts";

export class CareerExplainerError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "CareerExplainerError";
    this.statusCode = statusCode;
  }
}

export interface CareerExplainInputMatch {
  title: string;
  compatibilityScore: number;
  matchLevel: string;
  matchedRequiredSkills: string[];
  matchedOptionalSkills: string[];
  missingSkills: string[];
  academicAlignmentSummary: string;
  softSkillAlignmentSummary: string;
  interestAlignmentSummary: string;
}

export interface CareerExplainRequest {
  student: {
    fullName: string;
    academicLevel: string;
    majorOrTrack?: string;
    targetGoal?: string;
    careerInterests: string[];
  };
  sourceSummary: {
    hasResume: boolean;
    resumeFileName: string;
    technicalSkills: string[];
    softSkills: string[];
    hasAssessment: boolean;
    academicApi: number | null;
  };
  methodologyNote: string;
  topMatches: CareerExplainInputMatch[];
}

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function clampStrArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const s = clampStr(item, maxLen);
    if (s) {
      out.push(s);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

const CAREER_EXPLAIN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: {
      type: Type.STRING,
      description:
        "2-3 sentences summarizing why the top career match aligns with the student's actual profile and current compatibility evidence.",
    },
    topMatchAnalysis: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          careerTitle: { type: Type.STRING },
          rationale: { type: Type.STRING },
          keyStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          priorityGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          realisticNextStep: { type: Type.STRING },
        },
        required: [
          "careerTitle",
          "rationale",
          "keyStrengths",
          "priorityGaps",
          "realisticNextStep",
        ],
      },
    },
    pathComparison: {
      type: Type.STRING,
      description:
        "Clear plain-language comparison explaining practical differences between the top 2-3 recommended career paths for this student.",
    },
    cautionNote: {
      type: Type.STRING,
      description:
        "Honest disclaimer noting any missing source data (resume or performance assessment) and reminding that compatibility scores reflect profile alignment rather than hiring odds.",
    },
  },
  required: [
    "executiveSummary",
    "topMatchAnalysis",
    "pathComparison",
    "cautionNote",
  ],
};

export async function generateCareerExplanation(payload: CareerExplainRequest) {
  if (!isGeminiConfigured()) {
    throw new CareerExplainerError(
      "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
      503
    );
  }

  if (!payload || !payload.student || !Array.isArray(payload.topMatches) || payload.topMatches.length === 0) {
    throw new CareerExplainerError(
      "Valid student context and ranked career matches are required.",
      400
    );
  }

  const systemInstruction = [
    "You are an academic and career readiness advisor for PathForge AI.",
    "STRICT GROUNDING RULES:",
    "1. Use ONLY the provided student profile, extracted resume skills, assessment indicator, and deterministic career match data.",
    "2. NEVER fabricate qualifications, projects, coursework, degrees, certifications, skills, or experience.",
    "3. NEVER invent salary figures, job placement rates, demand growth percentages, or hiring probabilities.",
    "4. NEVER alter, question, or override the deterministic Career Compatibility Scores.",
    "5. NEVER claim a student is ready or qualified for a role when core required skills are listed as missing.",
    "6. Keep topMatchAnalysis focused strictly on the top 3 matches provided, concise, practical, and honest.",
  ].join("\n");

  const sanitizedInput = {
    student: {
      fullName: clampStr(payload.student.fullName, 120),
      academicLevel: clampStr(payload.student.academicLevel, 60),
      majorOrTrack: clampStr(payload.student.majorOrTrack, 120),
      targetGoal: clampStr(payload.student.targetGoal, 240),
      careerInterests: clampStrArray(payload.student.careerInterests, 12, 80),
    },
    sourceSummary: {
      hasResume: Boolean(payload.sourceSummary?.hasResume),
      resumeFileName: clampStr(payload.sourceSummary?.resumeFileName, 160),
      technicalSkills: clampStrArray(payload.sourceSummary?.technicalSkills, 40, 80),
      softSkills: clampStrArray(payload.sourceSummary?.softSkills, 25, 80),
      hasAssessment: Boolean(payload.sourceSummary?.hasAssessment),
      academicApi:
        typeof payload.sourceSummary?.academicApi === "number"
          ? payload.sourceSummary.academicApi
          : null,
    },
    methodologyNote: clampStr(payload.methodologyNote, 500),
    topMatches: payload.topMatches.slice(0, 3).map((m) => ({
      title: clampStr(m.title, 80),
      compatibilityScore: Number(m.compatibilityScore),
      matchLevel: clampStr(m.matchLevel, 40),
      matchedRequiredSkills: clampStrArray(m.matchedRequiredSkills, 15, 60),
      matchedOptionalSkills: clampStrArray(m.matchedOptionalSkills, 15, 60),
      missingSkills: clampStrArray(m.missingSkills, 15, 60),
      academicAlignmentSummary: clampStr(m.academicAlignmentSummary, 300),
      softSkillAlignmentSummary: clampStr(m.softSkillAlignmentSummary, 300),
      interestAlignmentSummary: clampStr(m.interestAlignmentSummary, 300),
    })),
  };

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await withGeminiTimeout(
      ai.models.generateContent({
        model: DEFAULT_GEMINI_MODEL,
        contents: `Analyze and explain the following deterministic Career Compatibility results:\n${JSON.stringify(
          sanitizedInput,
          null,
          2
        )}`,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: CAREER_EXPLAIN_SCHEMA,
        },
      }),
      "explaining career compatibility matches"
    );
    rawText = (response.text ?? "").trim();
  } catch (err) {
    const classified = classifyGeminiError(err, "explaining career compatibility matches");
    throw new CareerExplainerError(classified.message, classified.statusCode);
  }

  if (!rawText) {
    throw new CareerExplainerError(
      "Gemini returned an empty response while explaining career recommendations.",
      502
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new CareerExplainerError(
      "Gemini returned malformed JSON while explaining career recommendations.",
      502
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new CareerExplainerError(
      "Gemini returned an unexpected career explanation structure.",
      502
    );
  }

  const record = parsed as Record<string, unknown>;
  const topMatchAnalysis = Array.isArray(record.topMatchAnalysis)
    ? record.topMatchAnalysis
        .slice(0, 3)
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          careerTitle: clampStr(item.careerTitle, 100),
          rationale: clampStr(item.rationale, 500),
          keyStrengths: clampStrArray(item.keyStrengths, 5, 140),
          priorityGaps: clampStrArray(item.priorityGaps, 5, 140),
          realisticNextStep: clampStr(item.realisticNextStep, 320),
        }))
        .filter((item) => item.careerTitle && item.rationale)
    : [];

  return {
    executiveSummary:
      clampStr(record.executiveSummary, 2000) ||
      "Career compatibility analysis generated from the student's available records.",
    topMatchAnalysis,
    pathComparison:
      clampStr(record.pathComparison, 2000) ||
      "Compare required technical skills and alignment scores across the top career paths below.",
    cautionNote:
      clampStr(record.cautionNote, 800) ||
      "Career Compatibility Scores measure profile alignment across available evidence and do not predict hiring outcomes.",
    model: DEFAULT_GEMINI_MODEL,
  };
}

import { Type } from "@google/genai";
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_DIFFICULTIES,
  MOCK_INTERVIEW_TYPES,
} from "../src/data/interviewQuestions.ts";
import { INTERVIEW_EDUCATIONAL_DISCLAIMER } from "../src/lib/interviewEngine.ts";
import type {
  InterviewAnswerEvaluationPayload,
  InterviewCategory,
  InterviewDifficulty,
  InterviewQuestionItem,
  MockInterviewReport,
  MockInterviewType,
} from "../src/types/domain.ts";
import { DEFAULT_GEMINI_MODEL, getGeminiClient, isGeminiConfigured } from "./gemini.ts";

export class InterviewAssistantError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "InterviewAssistantError";
    this.statusCode = statusCode;
  }
}

export interface GenerateInterviewQuestionsRequest {
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  targetRole: string;
  count?: number;
  mockType?: MockInterviewType;
  studentContext?: string;
  skills?: string[];
  projects?: Array<{
    name: string;
    description: string;
    technologies: string[];
  }>;
  customProjectDescription?: string;
}

export interface GenerateInterviewQuestionsResponse {
  questions: InterviewQuestionItem[];
  generationMode: "gemini";
  modelUsed: string;
}

export interface EvaluateInterviewAnswerRequest {
  questionText: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  targetRole?: string;
  studentAnswer: string;
  studentContext?: string;
}

export interface GenerateMockFollowUpRequest {
  targetRole: string;
  interviewType: MockInterviewType;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  previousQuestion: string;
  previousAnswer: string;
  recentTurns?: Array<{ questionText: string; studentAnswer: string }>;
}

export interface GenerateMockFollowUpResponse {
  followUpQuestion: string;
  focusTopic: string;
  generationMode: "gemini";
  modelUsed: string;
}

export interface GenerateMockReportRequest {
  targetRole: string;
  interviewType: MockInterviewType;
  difficulty: InterviewDifficulty;
  turns: Array<{
    questionText: string;
    category: InterviewCategory;
    difficulty: InterviewDifficulty;
    isFollowUp: boolean;
    studentAnswer: string;
  }>;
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

function clampScore(value: unknown, fallback = 60): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isValidCategory(value: unknown): value is InterviewCategory {
  return (
    typeof value === "string" &&
    INTERVIEW_CATEGORIES.includes(value as InterviewCategory)
  );
}

function isValidDifficulty(value: unknown): value is InterviewDifficulty {
  return (
    typeof value === "string" &&
    INTERVIEW_DIFFICULTIES.includes(value as InterviewDifficulty)
  );
}

function isValidMockType(value: unknown): value is MockInterviewType {
  return (
    typeof value === "string" &&
    MOCK_INTERVIEW_TYPES.some((t) => t.value === value)
  );
}

function requireGeminiConfigured(): void {
  if (!isGeminiConfigured()) {
    throw new InterviewAssistantError(
      "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
      503
    );
  }
}

function mapGeminiCallError(err: unknown, actionLabel: string): never {
  if (err instanceof InterviewAssistantError) {
    throw err;
  }
  const message = err instanceof Error ? err.message : `Gemini failed during ${actionLabel}.`;
  const statusProp =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  const isRateLimited =
    statusProp === 429 ||
    /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message);
  if (isRateLimited) {
    throw new InterviewAssistantError(
      `Gemini API rate limit or quota exceeded while ${actionLabel}: ${message}`,
      429
    );
  }
  throw new InterviewAssistantError(
    `Gemini API error while ${actionLabel}: ${message}`,
    502
  );
}

function parseGeminiJson<T>(rawText: string, actionLabel: string): T {
  const cleaned = rawText.trim();
  if (!cleaned) {
    throw new InterviewAssistantError(
      `Gemini returned an empty response while ${actionLabel}.`,
      502
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new InterviewAssistantError(
      `Gemini returned malformed JSON while ${actionLabel}.`,
      502
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InterviewAssistantError(
      `Gemini returned an unexpected structure while ${actionLabel}.`,
      502
    );
  }
  return parsed as T;
}

const QUESTION_GEN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: {
            type: Type.STRING,
            description:
              "Clear, realistic interview question tailored to the student's context, target role, category, and difficulty. Do NOT include sample answers or answer keys.",
          },
          category: {
            type: Type.STRING,
            description: "Exact category name from the allowed categories list.",
          },
          focusTopic: {
            type: Type.STRING,
            description: "2-5 word core concept or topic assessed by this question.",
          },
          groundingNote: {
            type: Type.STRING,
            description:
              "1 short sentence explaining why this question fits the student's skills, projects, or target role.",
          },
          projectReference: {
            type: Type.STRING,
            description:
              "Exact project name from the provided student projects if grounded in a project, otherwise empty string.",
          },
        },
        required: [
          "question",
          "category",
          "focusTopic",
          "groundingNote",
          "projectReference",
        ],
      },
    },
  },
  required: ["questions"],
};

const ANSWER_EVAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER },
    dimensionScores: {
      type: Type.OBJECT,
      properties: {
        technicalCorrectness: { type: Type.NUMBER },
        conceptualUnderstanding: { type: Type.NUMBER },
        clarity: { type: Type.NUMBER },
        completeness: { type: Type.NUMBER },
        practicalApplication: { type: Type.NUMBER },
        communicationQuality: { type: Type.NUMBER },
      },
      required: [
        "technicalCorrectness",
        "conceptualUnderstanding",
        "clarity",
        "completeness",
        "practicalApplication",
        "communicationQuality",
      ],
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
    suggestedStrongerAnswer: { type: Type.STRING },
    followUpQuestion: { type: Type.STRING },
  },
  required: [
    "overallScore",
    "dimensionScores",
    "strengths",
    "missingConcepts",
    "improvements",
    "suggestedStrongerAnswer",
    "followUpQuestion",
  ],
};

const MOCK_FOLLOWUP_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    followUpQuestion: { type: Type.STRING },
    focusTopic: { type: Type.STRING },
  },
  required: ["followUpQuestion", "focusTopic"],
};

const MOCK_REPORT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER },
    summary: { type: Type.STRING },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    areasForImprovement: { type: Type.ARRAY, items: { type: Type.STRING } },
    conceptsToRevise: { type: Type.ARRAY, items: { type: Type.STRING } },
    communicationFeedback: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendedNextCategory: { type: Type.STRING },
  },
  required: [
    "overallScore",
    "summary",
    "strengths",
    "areasForImprovement",
    "conceptsToRevise",
    "communicationFeedback",
    "recommendedNextCategory",
  ],
};

export async function generateInterviewQuestions(
  payload: GenerateInterviewQuestionsRequest
): Promise<GenerateInterviewQuestionsResponse> {
  requireGeminiConfigured();

  if (!isValidCategory(payload?.category)) {
    throw new InterviewAssistantError("A valid interview category is required.", 400);
  }
  if (!isValidDifficulty(payload?.difficulty)) {
    throw new InterviewAssistantError("A valid interview difficulty is required.", 400);
  }
  if (payload.mockType !== undefined && !isValidMockType(payload.mockType)) {
    throw new InterviewAssistantError("Invalid mock interview type.", 400);
  }

  const count = Math.min(10, Math.max(1, Math.round(Number(payload.count ?? 4))));
  const targetRole = clampStr(payload.targetRole, 120) || "Software Engineer";
  const studentContext = clampStr(payload.studentContext, 1200);
  const skills = clampStrArray(payload.skills, 25, 60);
  const customProjectDescription = clampStr(payload.customProjectDescription, 1200);
  const projects = Array.isArray(payload.projects)
    ? payload.projects
        .slice(0, 5)
        .map((p) => ({
          name: clampStr(p?.name, 100),
          description: clampStr(p?.description, 300),
          technologies: clampStrArray(p?.technologies, 8, 40),
        }))
        .filter((p) => p.name.length > 0 || p.description.length > 0)
    : [];

  if (
    payload.category === "Project-Based Questions" &&
    projects.length === 0 &&
    !customProjectDescription
  ) {
    throw new InterviewAssistantError(
      "Project-Based Questions require at least one analyzed resume project or a project description from the student.",
      400
    );
  }

  const projectBlock =
    projects.length > 0
      ? projects
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.name || "Untitled Project"} | Tech: ${
                p.technologies.join(", ") || "Not specified"
              } | Summary: ${p.description || "No summary provided"}`
          )
          .join("\n")
      : customProjectDescription
        ? `Student-described project: ${customProjectDescription}`
        : "No resume projects provided. Do NOT invent or assume any projects.";

  const systemInstruction = [
    "You are an expert technical & behavioral interview coach for PathForge AI.",
    "STRICT GROUNDING RULES:",
    "1. Generate ONLY realistic interview questions. NEVER include sample answers, hints, or answer keys inside the question text.",
    "2. NEVER invent projects, internships, employers, or skills not provided in the prompt.",
    "3. When generating Project-Based Questions, reference ONLY the explicitly supplied project name(s) or student-described project.",
    "4. Respect the requested difficulty level (Beginner = foundational definitions & core syntax/scenarios, Intermediate = practical application & tradeoffs, Advanced = system edge cases, internals, architecture, scaling).",
    `5. Allowed category names: ${INTERVIEW_CATEGORIES.join(", ")}.`,
  ].join("\n");

  const promptParts = [
    `Generate exactly ${count} ${payload.difficulty} interview questions.`,
    `Target Role: ${targetRole}`,
    payload.mockType
      ? `Mock Interview Mode: ${payload.mockType} (mix relevant categories naturally while staying appropriate for ${payload.mockType})`
      : `Selected Category: ${payload.category}`,
    `Verified Student Skills: ${skills.length > 0 ? skills.join(", ") : "None listed"}`,
    `Student Profile Context:\n${studentContext || "None provided"}`,
    `Verified Projects:\n${projectBlock}`,
  ].join("\n\n");

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: promptParts,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: QUESTION_GEN_SCHEMA,
      },
    });
    rawText = response.text ?? "";
  } catch (err) {
    mapGeminiCallError(err, "generating interview questions");
  }

  const parsed = parseGeminiJson<{ questions?: unknown[] }>(
    rawText,
    "generating interview questions"
  );
  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
  if (rawQuestions.length === 0) {
    throw new InterviewAssistantError(
      "Gemini returned an empty interview question list.",
      502
    );
  }

  const now = Date.now();
  const hasRealProjects = projects.length > 0 || Boolean(customProjectDescription);

  const questions: InterviewQuestionItem[] = rawQuestions
    .slice(0, count)
    .map((item, idx) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const questionText = clampStr(rec.question, 600);
      const resolvedCategory = isValidCategory(rec.category)
        ? rec.category
        : payload.category;
      const projRef = clampStr(rec.projectReference, 120);
      const isProjectSource =
        resolvedCategory === "Project-Based Questions" && hasRealProjects;

      const base: InterviewQuestionItem = {
        id: `ai-q-${now}-${idx + 1}`,
        question:
          questionText ||
          `Explain a core ${payload.difficulty.toLowerCase()} concept in ${resolvedCategory} relevant to ${targetRole}.`,
        category: resolvedCategory,
        difficulty: payload.difficulty,
        source: isProjectSource ? "resume_project" : "ai_generated",
        focusTopic: clampStr(rec.focusTopic, 80) || resolvedCategory,
        groundingNote:
          clampStr(rec.groundingNote, 200) ||
          `Generated for ${targetRole} (${resolvedCategory}, ${payload.difficulty}).`,
      };

      if (hasRealProjects && projRef) {
        base.projectReference = projRef;
      }
      return base;
    });

  return {
    questions,
    generationMode: "gemini",
    modelUsed: DEFAULT_GEMINI_MODEL,
  };
}

export async function evaluateInterviewAnswer(
  payload: EvaluateInterviewAnswerRequest
): Promise<InterviewAnswerEvaluationPayload> {
  requireGeminiConfigured();

  const questionText = clampStr(payload?.questionText, 1000);
  const studentAnswer = clampStr(payload?.studentAnswer, 5000);
  if (!questionText) {
    throw new InterviewAssistantError("Question text is required for evaluation.", 400);
  }
  if (!studentAnswer) {
    throw new InterviewAssistantError(
      "A non-empty student answer is required for evaluation.",
      400
    );
  }
  if (!isValidCategory(payload?.category)) {
    throw new InterviewAssistantError("A valid interview category is required.", 400);
  }
  if (!isValidDifficulty(payload?.difficulty)) {
    throw new InterviewAssistantError("A valid interview difficulty is required.", 400);
  }

  const targetRole = clampStr(payload.targetRole, 120) || "Target Engineering Role";
  const studentContext = clampStr(payload.studentContext, 900);

  const systemInstruction = [
    "You are an objective, supportive technical & behavioral interview evaluator for PathForge AI.",
    "STRICT RULES:",
    "1. Evaluate ONLY the student's actual submitted answer against the asked question across 6 dimensions (0-100): technicalCorrectness, conceptualUnderstanding, clarity, completeness, practicalApplication, communicationQuality.",
    "2. Be honest when an answer is vague, incomplete, or inaccurate—do NOT inflate scores.",
    "3. Never claim to predict real hiring probability or job offer likelihood; keep feedback purely educational.",
    "4. Provide actionable strengths, missingConcepts, improvements, one suggestedStrongerAnswer, and one concise followUpQuestion.",
  ].join("\n");

  const prompt = [
    `Category: ${payload.category} | Difficulty: ${payload.difficulty} | Target Role: ${targetRole}`,
    studentContext ? `Student Context: ${studentContext}` : "",
    `Interview Question:\n${questionText}`,
    `Student Answer:\n${studentAnswer}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: ANSWER_EVAL_SCHEMA,
      },
    });
    rawText = response.text ?? "";
  } catch (err) {
    mapGeminiCallError(err, "evaluating interview answer");
  }

  const parsed = parseGeminiJson<Record<string, unknown>>(
    rawText,
    "evaluating interview answer"
  );
  const rawDims = (
    parsed.dimensionScores && typeof parsed.dimensionScores === "object"
      ? parsed.dimensionScores
      : {}
  ) as Record<string, unknown>;

  const dimensionScores = {
    technicalCorrectness: clampScore(rawDims.technicalCorrectness),
    conceptualUnderstanding: clampScore(rawDims.conceptualUnderstanding),
    clarity: clampScore(rawDims.clarity),
    completeness: clampScore(rawDims.completeness),
    practicalApplication: clampScore(rawDims.practicalApplication),
    communicationQuality: clampScore(rawDims.communicationQuality),
  };

  const computedAvg = Math.round(
    (dimensionScores.technicalCorrectness +
      dimensionScores.conceptualUnderstanding +
      dimensionScores.clarity +
      dimensionScores.completeness +
      dimensionScores.practicalApplication +
      dimensionScores.communicationQuality) /
      6
  );

  return {
    evaluationMode: "gemini",
    modelUsed: DEFAULT_GEMINI_MODEL,
    overallScore: clampScore(parsed.overallScore, computedAvg),
    dimensionScores,
    strengths: clampStrArray(parsed.strengths, 5, 240),
    missingConcepts: clampStrArray(parsed.missingConcepts, 5, 240),
    improvements: clampStrArray(parsed.improvements, 5, 240),
    suggestedStrongerAnswer:
      clampStr(parsed.suggestedStrongerAnswer, 1800) ||
      "Structure your answer with a clear definition, core mechanism, tradeoffs, and one concrete example.",
    followUpQuestion:
      clampStr(parsed.followUpQuestion, 400) ||
      "What edge case or performance constraint would change your approach?",
    educationalNotice: INTERVIEW_EDUCATIONAL_DISCLAIMER,
  };
}

export async function generateMockFollowUp(
  payload: GenerateMockFollowUpRequest
): Promise<GenerateMockFollowUpResponse> {
  requireGeminiConfigured();

  const previousQuestion = clampStr(payload?.previousQuestion, 800);
  const previousAnswer = clampStr(payload?.previousAnswer, 3500);
  if (!previousQuestion || !previousAnswer) {
    throw new InterviewAssistantError(
      "Both previousQuestion and previousAnswer are required to generate a follow-up question.",
      400
    );
  }
  if (!isValidCategory(payload?.category)) {
    throw new InterviewAssistantError("A valid category is required.", 400);
  }
  if (!isValidDifficulty(payload?.difficulty)) {
    throw new InterviewAssistantError("A valid difficulty is required.", 400);
  }
  if (!isValidMockType(payload?.interviewType)) {
    throw new InterviewAssistantError("A valid mock interview type is required.", 400);
  }

  const targetRole = clampStr(payload.targetRole, 120) || "Software Engineer";
  const recentHistory = Array.isArray(payload.recentTurns)
    ? payload.recentTurns
        .slice(-3)
        .map(
          (t, i) =>
            `Turn ${i + 1} Q: ${clampStr(t?.questionText, 300)}\nTurn ${i + 1} A: ${clampStr(
              t?.studentAnswer,
              500
            )}`
        )
        .join("\n")
    : "";

  const systemInstruction = [
    "You are conducting an adaptive live mock interview for PathForge AI.",
    "Ask ONE concise, realistic follow-up question directly probing a gap, tradeoff, edge case, or concrete example in the candidate's previous answer.",
    "Do not repeat earlier questions or give away the answer.",
  ].join("\n");

  const prompt = [
    `Target Role: ${targetRole} | Interview Type: ${payload.interviewType} | Category: ${payload.category} | Difficulty: ${payload.difficulty}`,
    recentHistory ? `Earlier Context:\n${recentHistory}` : "",
    `Latest Question: ${previousQuestion}`,
    `Candidate Answer: ${previousAnswer}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: MOCK_FOLLOWUP_SCHEMA,
      },
    });
    rawText = response.text ?? "";
  } catch (err) {
    mapGeminiCallError(err, "generating mock follow-up question");
  }

  const parsed = parseGeminiJson<Record<string, unknown>>(
    rawText,
    "generating mock follow-up question"
  );

  return {
    followUpQuestion:
      clampStr(parsed.followUpQuestion, 500) ||
      "Could you explain one concrete edge case or tradeoff in the approach you just described?",
    focusTopic: clampStr(parsed.focusTopic, 80) || "Adaptive Follow-Up",
    generationMode: "gemini",
    modelUsed: DEFAULT_GEMINI_MODEL,
  };
}

export async function generateMockInterviewReport(
  payload: GenerateMockReportRequest
): Promise<MockInterviewReport> {
  requireGeminiConfigured();

  if (!isValidDifficulty(payload?.difficulty)) {
    throw new InterviewAssistantError("A valid difficulty is required.", 400);
  }
  if (!isValidMockType(payload?.interviewType)) {
    throw new InterviewAssistantError("A valid mock interview type is required.", 400);
  }
  if (!Array.isArray(payload?.turns)) {
    throw new InterviewAssistantError("Mock interview turns array is required.", 400);
  }

  const answeredTurns = payload.turns
    .slice(0, 20)
    .map((t) => ({
      questionText: clampStr(t?.questionText, 600),
      category: isValidCategory(t?.category) ? t.category : "Programming Fundamentals",
      difficulty: isValidDifficulty(t?.difficulty) ? t.difficulty : payload.difficulty,
      isFollowUp: Boolean(t?.isFollowUp),
      studentAnswer: clampStr(t?.studentAnswer, 3000),
    }))
    .filter((t) => t.questionText.length > 0 && t.studentAnswer.length > 0);

  if (answeredTurns.length === 0) {
    throw new InterviewAssistantError(
      "At least one answered mock interview turn is required to generate a report.",
      400
    );
  }

  const targetRole = clampStr(payload.targetRole, 120) || "Software Engineer";
  const transcript = answeredTurns
    .map(
      (t, i) =>
        `Q${i + 1} [${t.category} | ${t.difficulty}${
          t.isFollowUp ? " | Follow-Up" : ""
        }]: ${t.questionText}\nAnswer: ${t.studentAnswer}`
    )
    .join("\n\n");

  const systemInstruction = [
    "You are an interview coach compiling an educational post-session mock interview report for PathForge AI.",
    "STRICT RULES:",
    "1. Base every strength, gap, and concept to revise strictly on the student's actual answers in the transcript.",
    "2. Never predict hiring probability or offer likelihood.",
    `3. recommendedNextCategory MUST be one of: ${INTERVIEW_CATEGORIES.join(", ")}.`,
  ].join("\n");

  const prompt = [
    `Target Role: ${targetRole} | Type: ${payload.interviewType} | Difficulty: ${payload.difficulty}`,
    `Mock Interview Transcript (${answeredTurns.length} responses):\n${transcript}`,
  ].join("\n\n");

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: MOCK_REPORT_SCHEMA,
      },
    });
    rawText = response.text ?? "";
  } catch (err) {
    mapGeminiCallError(err, "generating mock interview report");
  }

  const parsed = parseGeminiJson<Record<string, unknown>>(
    rawText,
    "generating mock interview report"
  );

  const recommendedNextCategory = isValidCategory(parsed.recommendedNextCategory)
    ? parsed.recommendedNextCategory
    : answeredTurns[0].category;

  return {
    overallScore: clampScore(parsed.overallScore, 65),
    summary:
      clampStr(parsed.summary, 1200) ||
      `Completed ${answeredTurns.length} mock interview responses for ${targetRole}.`,
    strengths: clampStrArray(parsed.strengths, 5, 240),
    areasForImprovement: clampStrArray(parsed.areasForImprovement, 5, 240),
    conceptsToRevise: clampStrArray(parsed.conceptsToRevise, 6, 200),
    communicationFeedback: clampStrArray(parsed.communicationFeedback, 4, 240),
    recommendedNextCategory,
    evaluationMode: "gemini",
    modelUsed: DEFAULT_GEMINI_MODEL,
    educationalNotice: INTERVIEW_EDUCATIONAL_DISCLAIMER,
  };
}

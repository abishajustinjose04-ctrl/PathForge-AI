import { Type } from "@google/genai";
import { DEFAULT_GEMINI_MODEL, getGeminiClient, isGeminiConfigured } from "./gemini.ts";

export class AdmissionAssistantError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AdmissionAssistantError";
    this.statusCode = statusCode;
  }
}

export interface AdmissionChatRequest {
  question: string;
  studentContext?: string;
}

export interface AdmissionChatAnswer {
  answerSummary: string;
  keyPoints: string[];
  verifiedInformation: string[];
  generalGuidance: string[];
  actionSteps: string[];
  uncertaintyNote: string;
  model: string;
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

const ADMISSION_CHAT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answerSummary: {
      type: Type.STRING,
      description:
        "2-5 sentence direct, student-friendly answer to the admission question. If the question needs institution-specific facts that were not provided, say so plainly here.",
    },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-6 short bullet points summarizing the most important takeaways.",
    },
    verifiedInformation: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "ONLY facts explicitly supplied by the student or their counselor context (e.g., their marks, course, location). Empty if none were provided. Never restate invented institutional facts here.",
    },
    generalGuidance: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "General, non-institution-specific admission advice (e.g., how statements of purpose are typically structured). Each item must be clearly general guidance, not a claimed fact about a specific institution.",
    },
    actionSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 practical next steps the student can take now.",
    },
    uncertaintyNote: {
      type: Type.STRING,
      description:
        "Plain-language note listing exactly which details (deadlines, eligibility criteria, fees, cutoffs, requirements) could NOT be verified and must be confirmed with the official institution.",
    },
  },
  required: [
    "answerSummary",
    "keyPoints",
    "verifiedInformation",
    "generalGuidance",
    "actionSteps",
    "uncertaintyNote",
  ],
};

const SYSTEM_INSTRUCTION = [
  "You are an admission guidance assistant for PathForge AI, helping counselors advise students.",
  "STRICT GROUNDING RULES:",
  "1. NEVER invent, estimate, or state admission deadlines, eligibility criteria, minimum marks, fees, cutoffs, seat availability, ranking lists, or specific college/university requirements.",
  "2. Clearly separate VERIFIED information (facts the student/counselor provided in the context) from GENERAL GUIDANCE (typical admission practices described in general terms).",
  "3. When any institution-specific detail is needed but not provided, say plainly that it is unknown and must be verified with the official institution's admissions office or website.",
  "4. NEVER guarantee or predict admission outcomes. Never state probabilities of acceptance.",
  "5. Be encouraging, clear, and structured. Use plain language suitable for students.",
  "6. Keep every array item short and self-contained.",
].join("\n");

export async function generateAdmissionAnswer(
  payload: AdmissionChatRequest
): Promise<AdmissionChatAnswer> {
  if (!isGeminiConfigured()) {
    throw new AdmissionAssistantError(
      "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
      503
    );
  }

  const question = clampStr(payload.question, 2000);
  if (!question) {
    throw new AdmissionAssistantError(
      "A non-empty admission question is required.",
      400
    );
  }

  const studentContext = clampStr(payload.studentContext, 500);
  const promptParts = [
    studentContext
      ? `Student / Counselor Provided Context (treat as verified):\n${studentContext}`
      : "No verified student context was provided. Treat all institutional specifics as unknown.",
    "--- STUDENT QUESTION ---",
    question,
    "--- END STUDENT QUESTION ---",
  ].join("\n\n");

  const ai = getGeminiClient();
  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: promptParts,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: ADMISSION_CHAT_SCHEMA,
      },
    });
    rawText = (response.text ?? "").trim();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini API call failed.";
    throw new AdmissionAssistantError(`Gemini API error: ${message}`, 502);
  }

  if (!rawText) {
    throw new AdmissionAssistantError(
      "Gemini returned an empty response for this admission question.",
      502
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AdmissionAssistantError(
      "Gemini returned malformed JSON for this admission question. Please try asking again.",
      502
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AdmissionAssistantError(
      "Gemini returned an unexpected admission answer structure.",
      502
    );
  }

  const record = parsed as Record<string, unknown>;
  const answerSummary = clampStr(record.answerSummary, 3000);

  return {
    answerSummary:
      answerSummary ||
      "No structured answer was returned. Please rephrase the question or verify details with the institution directly.",
    keyPoints: clampStrArray(record.keyPoints, 8, 240),
    verifiedInformation: clampStrArray(record.verifiedInformation, 8, 240),
    generalGuidance: clampStrArray(record.generalGuidance, 8, 240),
    actionSteps: clampStrArray(record.actionSteps, 6, 240),
    uncertaintyNote:
      clampStr(record.uncertaintyNote, 1000) ||
      "Institution-specific deadlines, eligibility criteria, fees, and cutoffs were not verified. Confirm all details with the official admissions office.",
    model: DEFAULT_GEMINI_MODEL,
  };
}

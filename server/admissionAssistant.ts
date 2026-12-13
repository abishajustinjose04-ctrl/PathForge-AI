import { Type } from "@google/genai";
import { findRelevantAdmissionFaqs } from "../src/lib/admissionEngine.ts";
import { DEFAULT_GEMINI_MODEL, getGeminiClient, isGeminiConfigured } from "./gemini.ts";

export class AdmissionAssistantError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AdmissionAssistantError";
    this.statusCode = statusCode;
  }
}

export interface AdmissionConversationHistoryItem {
  role: "student" | "assistant";
  text: string;
}

export interface AdmissionChatRequest {
  question: string;
  studentContext?: string;
  conversationHistory?: AdmissionConversationHistoryItem[];
}

export interface AdmissionChatAnswer {
  answerSummary: string;
  keyPoints: string[];
  verifiedInformation: string[];
  generalGuidance: string[];
  actionSteps: string[];
  uncertaintyNote: string;
  model: string;
  generationMode: "gemini";
  matchedFaqIds: string[];
  followUpSuggestions: string[];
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

function formatConversationHistory(
  history: unknown
): string {
  if (!Array.isArray(history) || history.length === 0) return "";
  const recent = history.slice(-6);
  const lines: string[] = [];
  for (const turn of recent) {
    if (!turn || typeof turn !== "object") continue;
    const item = turn as { role?: unknown; text?: unknown };
    const roleLabel = item.role === "assistant" ? "Assistant" : "Student";
    const text = clampStr(item.text, 500);
    if (text) {
      lines.push(`${roleLabel}: ${text}`);
    }
  }
  return lines.join("\n");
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
        "ONLY facts explicitly supplied by the student/counselor context or verbatim verified standard FAQ statements provided in the prompt. Never put invented institutional facts here.",
    },
    generalGuidance: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "General, non-institution-specific admission advice (e.g., how statements of purpose or degree pathways work). Each item must be clearly general guidance, not a claimed fact about a specific institution.",
    },
    actionSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3-5 practical next steps the student can take now.",
    },
    uncertaintyNote: {
      type: Type.STRING,
      description:
        "Plain-language note listing exactly which details (deadlines, eligibility criteria, fees, cutoffs, seat quotas, requirements) could NOT be verified and must be confirmed with the official institution.",
    },
    followUpSuggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "2-3 concise follow-up admission questions the student might want to ask next.",
    },
  },
  required: [
    "answerSummary",
    "keyPoints",
    "verifiedInformation",
    "generalGuidance",
    "actionSteps",
    "uncertaintyNote",
    "followUpSuggestions",
  ],
};

const SYSTEM_INSTRUCTION = [
  "You are an AI Admission Counsellor for PathForge AI, helping counselors and students navigate college and postgraduate admissions.",
  "STRICT GROUNDING RULES:",
  "1. NEVER invent, estimate, or state specific institution deadlines, cutoffs, minimum marks, fees, seat availability, scholarship dollar amounts, or college-specific requirements.",
  "2. Clearly separate VERIFIED INFORMATION (facts explicitly supplied in the student context or the verified standard FAQ snippets) from GENERAL GUIDANCE (typical admission practices described generally).",
  "3. When any institution-specific detail is needed but not provided, state plainly that it is unverified and must be confirmed on the target institution's official admissions portal or prospectus.",
  "4. NEVER guarantee admission or quote acceptance probabilities.",
  "5. Keep language encouraging, practical, structured, and easy for students to act upon.",
  "6. Keep every list item concise and self-contained.",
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

  const studentContext = clampStr(payload.studentContext, 900);
  const matchedFaqs = findRelevantAdmissionFaqs(question, 4);
  const faqGroundingBlock =
    matchedFaqs.length > 0
      ? matchedFaqs
          .map(
            (faq) =>
              `- [${faq.id} | ${faq.category} | ${faq.verificationScope}]\n  Q: ${faq.question}\n  Verified Standard Guidance: ${faq.verifiedAnswer}\n  Reminder: ${faq.officialVerificationReminder}`
          )
          .join("\n")
      : "No direct FAQ snippet matched this exact phrasing; rely only on verified student context and general non-institutional guidance.";

  const historyBlock = formatConversationHistory(payload.conversationHistory);

  const promptParts = [
    studentContext
      ? `--- VERIFIED STUDENT CONTEXT ---\n${studentContext}`
      : "--- VERIFIED STUDENT CONTEXT ---\nNone provided. Treat all institutional specifics as unknown.",
    `--- VERIFIED ADMISSION FAQ KNOWLEDGE BASE ---\n${faqGroundingBlock}`,
    ...(historyBlock
      ? [`--- RECENT CONVERSATION HISTORY ---\n${historyBlock}`]
      : []),
    `--- CURRENT STUDENT QUESTION ---\n${question}`,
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
    const statusProp =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 0;
    const isRateLimited =
      statusProp === 429 ||
      /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message);
    if (isRateLimited) {
      throw new AdmissionAssistantError(
        `Gemini API rate limit or quota exceeded: ${message}`,
        429
      );
    }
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
    generationMode: "gemini",
    matchedFaqIds: matchedFaqs.map((faq) => faq.id),
    followUpSuggestions: clampStrArray(record.followUpSuggestions, 3, 140),
  };
}

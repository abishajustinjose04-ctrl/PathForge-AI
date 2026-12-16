import { ThinkingLevel, Type } from "@google/genai";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import {
  classifyGeminiError,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_RESUME_GEMINI_TIMEOUT_MS,
  FAST_FALLBACK_GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  withGeminiTimeout,
} from "./gemini.ts";

export const MAX_RESUME_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MIN_EXTRACTED_CHARS = 60;
const MAX_GEMINI_INPUT_CHARS = 24000;

export class ResumeProcessingError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "ResumeProcessingError";
    this.statusCode = statusCode;
  }
}

function clampStr(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function clampStrArray(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const cleaned = clampStr(item, maxLen);
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      out.push(cleaned);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

export function detectSupportedResumeType(
  fileName: string,
  mimeType: string,
  buffer: Buffer
): "pdf" | "docx" {
  const lower = fileName.toLowerCase();
  const isPdfExt = lower.endsWith(".pdf");
  const isDocxExt = lower.endsWith(".docx");

  if (!isPdfExt && !isDocxExt) {
    throw new ResumeProcessingError(
      "Unsupported file type. Please upload a PDF (.pdf) or Word (.docx) document.",
      400
    );
  }

  if (buffer.length === 0) {
    throw new ResumeProcessingError("The uploaded file is empty.", 400);
  }
  if (buffer.length > MAX_RESUME_FILE_BYTES) {
    throw new ResumeProcessingError(
      "File exceeds the maximum allowed size of 5 MB.",
      413
    );
  }

  // Verify magic bytes rather than trusting file extension alone
  if (isPdfExt) {
    const isPdfHeader =
      buffer.length >= 4 &&
      buffer[0] === 0x25 && // %
      buffer[1] === 0x50 && // P
      buffer[2] === 0x44 && // D
      buffer[3] === 0x46; // F
    if (!isPdfHeader) {
      throw new ResumeProcessingError(
        "The file has a .pdf extension but does not contain valid PDF binary headers.",
        400
      );
    }
    if (
      mimeType &&
      mimeType !== "application/pdf" &&
      mimeType !== "application/octet-stream"
    ) {
      throw new ResumeProcessingError(
        `Invalid MIME type (${mimeType}) for PDF document.`,
        400
      );
    }
    return "pdf";
  }

  // DOCX is a ZIP container (PK\x03\x04)
  const isZipHeader =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  if (!isZipHeader) {
    throw new ResumeProcessingError(
      "The file has a .docx extension but does not contain a valid DOCX archive header.",
      400
    );
  }

  const allowedDocxMimes = new Set([
    "",
    "application/octet-stream",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]);
  if (mimeType && !allowedDocxMimes.has(mimeType)) {
    throw new ResumeProcessingError(
      `Invalid MIME type (${mimeType}) for DOCX document.`,
      400
    );
  }

  return "docx";
}

export async function extractResumeText(
  fileType: "pdf" | "docx",
  buffer: Buffer
): Promise<string> {
  if (fileType === "pdf") {
    let rawText = "";
    try {
      const result = await extractText(new Uint8Array(buffer), { mergePages: true });
      rawText = typeof result.text === "string" ? result.text : "";
    } catch (err) {
      const msg = err instanceof Error ? err.message : "PDF parsing error";
      throw new ResumeProcessingError(
        `Could not extract text from this PDF (${msg}). Ensure the PDF is not password-protected or corrupted.`,
        422
      );
    }

    const normalized = rawText
      .replace(/\u0000/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const nonSpaceLength = normalized.replace(/\s+/g, "").length;
    if (nonSpaceLength < MIN_EXTRACTED_CHARS) {
      throw new ResumeProcessingError(
        "This PDF appears to be scanned or image-based with little selectable text. Optical character recognition (OCR) is not enabled—please upload a text-based PDF or DOCX document.",
        422
      );
    }
    return normalized;
  }

  // DOCX extraction
  try {
    const result = await mammoth.extractRawText({ buffer });
    const normalized = (result.value ?? "")
      .replace(/\u0000/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const nonSpaceLength = normalized.replace(/\s+/g, "").length;
    if (nonSpaceLength < MIN_EXTRACTED_CHARS) {
      throw new ResumeProcessingError(
        "This DOCX document contains too little readable text to analyze as a resume.",
        422
      );
    }
    return normalized;
  } catch (err) {
    if (err instanceof ResumeProcessingError) throw err;
    const msg = err instanceof Error ? err.message : "DOCX parsing error";
    throw new ResumeProcessingError(
      `Could not extract text from this DOCX file (${msg}).`,
      422
    );
  }
}

const RESUME_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    overallSummary: {
      type: Type.STRING,
      description: "2-3 sentence factual overview of the candidate profile and resume quality.",
    },
    profile: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        location: { type: Type.STRING },
        links: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ["fullName", "email", "phone", "location", "links"],
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          institution: { type: Type.STRING },
          degree: { type: Type.STRING },
          field: { type: Type.STRING },
          period: { type: Type.STRING },
          details: { type: Type.STRING },
        },
        required: ["institution", "degree", "field", "period", "details"],
      },
    },
    technicalSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              "Short category such as Languages, Frameworks & Libraries, Data & ML, Cloud & DevOps, Databases, Tools & Platforms",
          },
          evidence: {
            type: Type.STRING,
            description: "Exact brief reference to where this skill appears in the resume.",
          },
        },
        required: ["name", "category", "evidence"],
      },
    },
    softSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          evidence: {
            type: Type.STRING,
            description: "Factual evidence from the resume demonstrating this soft skill.",
          },
        },
        required: ["name", "evidence"],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          summary: { type: Type.STRING },
          technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvedBullet: {
            type: Type.STRING,
            description:
              "Clearer, stronger phrasing of the project description using ONLY facts present in the resume (never invent metrics).",
          },
          improvementRationale: { type: Type.STRING },
        },
        required: [
          "name",
          "summary",
          "technologies",
          "improvedBullet",
          "improvementRationale",
        ],
      },
    },
    workExperience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          organization: { type: Type.STRING },
          period: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["role", "organization", "period", "highlights"],
      },
    },
    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
    achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
    strengths: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
          evidence: { type: Type.STRING },
        },
        required: ["title", "detail", "evidence"],
      },
    },
    missingOrUnderrepresentedSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ["skill", "reason"],
      },
    },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          area: { type: Type.STRING },
          suggestion: { type: Type.STRING },
          priority: { type: Type.STRING },
        },
        required: ["area", "suggestion", "priority"],
      },
    },
    formattingAndContentIssues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          issue: { type: Type.STRING },
          fix: { type: Type.STRING },
        },
        required: ["issue", "fix"],
      },
    },
    missingInformation: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    "overallSummary",
    "profile",
    "education",
    "technicalSkills",
    "softSkills",
    "projects",
    "workExperience",
    "certifications",
    "achievements",
    "strengths",
    "missingOrUnderrepresentedSkills",
    "recommendations",
    "formattingAndContentIssues",
    "missingInformation",
  ],
};

function normalizeAnalysisPayload(raw: Record<string, unknown>) {
  const rawProfile =
    raw.profile && typeof raw.profile === "object"
      ? (raw.profile as Record<string, unknown>)
      : {};

  const profile = {
    fullName: clampStr(rawProfile.fullName, 160),
    email: clampStr(rawProfile.email, 160),
    phone: clampStr(rawProfile.phone, 60),
    location: clampStr(rawProfile.location, 160),
    links: clampStrArray(rawProfile.links, 10, 240),
  };

  const education = Array.isArray(raw.education)
    ? raw.education
        .slice(0, 12)
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
        .map((e) => ({
          institution: clampStr(e.institution, 160),
          degree: clampStr(e.degree, 160),
          field: clampStr(e.field, 140),
          period: clampStr(e.period, 80),
          details: clampStr(e.details, 300),
        }))
        .filter((e) => e.institution || e.degree)
    : [];

  const technicalSkills = Array.isArray(raw.technicalSkills)
    ? raw.technicalSkills
        .slice(0, 40)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
        .map((s) => ({
          name: clampStr(s.name, 80),
          category: clampStr(s.category, 60) || "Technical",
          evidence: clampStr(s.evidence, 240) || "Listed in resume",
        }))
        .filter((s) => s.name)
    : [];

  const softSkills = Array.isArray(raw.softSkills)
    ? raw.softSkills
        .slice(0, 25)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
        .map((s) => ({
          name: clampStr(s.name, 80),
          evidence: clampStr(s.evidence, 240) || "Demonstrated in resume",
        }))
        .filter((s) => s.name)
    : [];

  // Build deterministic category breakdown + flatSkills list for Career Engine & Recharts
  const categoryMap = new Map<string, string[]>();
  for (const skill of technicalSkills) {
    const existing = categoryMap.get(skill.category) ?? [];
    if (!existing.includes(skill.name)) {
      existing.push(skill.name);
      categoryMap.set(skill.category, existing);
    }
  }
  if (softSkills.length > 0) {
    categoryMap.set(
      "Soft & Leadership Skills",
      softSkills.map((s) => s.name)
    );
  }

  const skillCategories = Array.from(categoryMap.entries())
    .slice(0, 12)
    .map(([category, skills]) => ({
      category,
      count: skills.length,
      skills: skills.slice(0, 25),
    }));

  const flatSkills = clampStrArray(
    [...technicalSkills.map((s) => s.name), ...softSkills.map((s) => s.name)],
    65,
    80
  );

  const projects = Array.isArray(raw.projects)
    ? raw.projects
        .slice(0, 15)
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
        .map((p) => ({
          name: clampStr(p.name, 140),
          summary: clampStr(p.summary, 400),
          technologies: clampStrArray(p.technologies, 12, 60),
          improvedBullet: clampStr(p.improvedBullet, 400),
          improvementRationale: clampStr(p.improvementRationale, 300),
        }))
        .filter((p) => p.name || p.summary)
    : [];

  const workExperience = Array.isArray(raw.workExperience)
    ? raw.workExperience
        .slice(0, 15)
        .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === "object"))
        .map((w) => ({
          role: clampStr(w.role, 140),
          organization: clampStr(w.organization, 140),
          period: clampStr(w.period, 80),
          highlights: clampStrArray(w.highlights, 8, 300),
        }))
        .filter((w) => w.role || w.organization)
    : [];

  const certifications = clampStrArray(raw.certifications, 20, 160);
  const achievements = clampStrArray(raw.achievements, 20, 240);

  const strengths = Array.isArray(raw.strengths)
    ? raw.strengths
        .slice(0, 12)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
        .map((s) => ({
          title: clampStr(s.title, 120),
          detail: clampStr(s.detail, 320),
          evidence: clampStr(s.evidence, 240),
        }))
        .filter((s) => s.title)
    : [];

  const missingOrUnderrepresentedSkills = Array.isArray(
    raw.missingOrUnderrepresentedSkills
  )
    ? raw.missingOrUnderrepresentedSkills
        .slice(0, 15)
        .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === "object"))
        .map((g) => ({
          skill: clampStr(g.skill, 100),
          reason: clampStr(g.reason, 300),
        }))
        .filter((g) => g.skill)
    : [];

  const recommendations = Array.isArray(raw.recommendations)
    ? raw.recommendations
        .slice(0, 15)
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
        .map((r) => {
          const rawPriority = clampStr(r.priority, 20);
          const priority: "High" | "Medium" | "Low" =
            rawPriority === "High" || rawPriority === "Low" ? rawPriority : "Medium";
          return {
            area: clampStr(r.area, 100),
            suggestion: clampStr(r.suggestion, 360),
            priority,
          };
        })
        .filter((r) => r.area && r.suggestion)
    : [];

  const formattingAndContentIssues = Array.isArray(raw.formattingAndContentIssues)
    ? raw.formattingAndContentIssues
        .slice(0, 15)
        .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
        .map((i) => ({
          issue: clampStr(i.issue, 160),
          fix: clampStr(i.fix, 320),
        }))
        .filter((i) => i.issue && i.fix)
    : [];

  const missingInformation = clampStrArray(raw.missingInformation, 15, 200);
  const overallSummary =
    clampStr(raw.overallSummary, 2000) ||
    "Resume text extracted and analyzed. Review the structured breakdown below.";

  return {
    overallSummary,
    profile,
    education,
    technicalSkills,
    softSkills,
    flatSkills,
    skillCategories,
    projects,
    workExperience,
    certifications,
    achievements,
    strengths,
    missingOrUnderrepresentedSkills,
    recommendations,
    formattingAndContentIssues,
    missingInformation,
  };
}

export async function analyzeResumeDocument(params: {
  fileName: string;
  mimeType: string;
  fileBase64: string;
  targetRole?: string;
  studentContext?: string;
}) {
  if (!isGeminiConfigured()) {
    throw new ResumeProcessingError(
      "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
      503
    );
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(params.fileBase64, "base64");
  } catch {
    throw new ResumeProcessingError("Invalid base64 file encoding.", 400);
  }

  const extractStartedAt = Date.now();
  const fileType = detectSupportedResumeType(params.fileName, params.mimeType, buffer);
  const extractedText = await extractResumeText(fileType, buffer);
  const extractMs = Date.now() - extractStartedAt;
  const clampedText = extractedText.slice(0, MAX_GEMINI_INPUT_CHARS);

  const systemInstruction = [
    "You are an expert academic and career resume analyst.",
    "STRICT GROUNDING RULES:",
    "1. Extract ONLY facts, skills, projects, education, certifications, and achievements explicitly present in the provided resume text.",
    "2. NEVER invent qualifications, employers, degrees, certifications, tools, or numeric metrics.",
    "3. Every extracted technicalSkill and softSkill MUST cite concrete, concise evidence from the resume text.",
    "4. For each project's improvedBullet, rewrite the existing project description to be clearer and action-oriented WITHOUT fabricating numbers, percentages, or unstated technologies.",
    "5. Do NOT generate ATS scores, percentages, or claim compatibility with specific ATS platforms.",
    "6. Identify genuine formatting/content issues (e.g., missing impact metrics, vague verbs, dense text, missing contact links) and missing standard resume sections.",
    "7. Keep evidence strings, rationales, and recommendations concise (1 crisp sentence each) so the structured JSON stays focused and complete.",
  ].join("\n");

  const promptParts = [
    params.targetRole?.trim()
      ? `Target Role / Goal Context: ${params.targetRole.trim().slice(0, 160)}`
      : "",
    params.studentContext?.trim()
      ? `Student Profile Context: ${params.studentContext.trim().slice(0, 240)}`
      : "",
    "--- BEGIN RESUME TEXT ---",
    clampedText,
    "--- END RESUME TEXT ---",
  ]
    .filter(Boolean)
    .join("\n\n");

  const ai = getGeminiClient();
  const geminiStartedAt = Date.now();
  let rawJsonText = "";
  let usedModel = DEFAULT_GEMINI_MODEL;

  const invokeModel = async (modelName: string, timeoutMs: number): Promise<string> => {
    const response = await withGeminiTimeout(
      (signal) =>
        ai.models.generateContent({
          model: modelName,
          contents: promptParts,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema: RESUME_RESPONSE_SCHEMA,
            ...(modelName === DEFAULT_GEMINI_MODEL
              ? {
                  thinkingConfig: {
                    thinkingLevel: ThinkingLevel.LOW,
                  },
                }
              : {}),
            abortSignal: signal,
            httpOptions: {
              timeout: timeoutMs,
              retryOptions: {
                attempts: 1,
              },
            },
          },
        }),
      "analyzing your resume",
      timeoutMs
    );
    return (response.text ?? "").trim();
  };

  const primaryTimeoutMs = Math.min(DEFAULT_RESUME_GEMINI_TIMEOUT_MS, 45_000);
  try {
    rawJsonText = await invokeModel(DEFAULT_GEMINI_MODEL, primaryTimeoutMs);
    console.info(
      `[ResumeAnalyzer] Completed (${fileType}, ${clampedText.length} chars) | model=${usedModel} | extract=${extractMs}ms | gemini=${Date.now() - geminiStartedAt}ms`
    );
  } catch (primaryErr) {
    const primaryClassified = classifyGeminiError(primaryErr, "analyzing your resume");
    const shouldTryFallback =
      primaryClassified.statusCode === 429 ||
      primaryClassified.statusCode === 503 ||
      primaryClassified.statusCode === 504;

    if (!shouldTryFallback) {
      console.info(
        `[ResumeAnalyzer] Stopped (${fileType}, ${clampedText.length} chars) | model=${usedModel} | extract=${extractMs}ms | gemini=${Date.now() - geminiStartedAt}ms | status=${primaryClassified.statusCode}`
      );
      throw new ResumeProcessingError(
        primaryClassified.message,
        primaryClassified.statusCode
      );
    }

    const elapsedMs = Date.now() - geminiStartedAt;
    const remainingBudgetMs = Math.max(
      30_000,
      DEFAULT_RESUME_GEMINI_TIMEOUT_MS - elapsedMs
    );
    usedModel = FAST_FALLBACK_GEMINI_MODEL;
    console.info(
      `[ResumeAnalyzer] Switching to ${usedModel} after ${DEFAULT_GEMINI_MODEL} returned status=${primaryClassified.statusCode} in ${elapsedMs}ms`
    );

    try {
      rawJsonText = await invokeModel(usedModel, remainingBudgetMs);
      console.info(
        `[ResumeAnalyzer] Completed (${fileType}, ${clampedText.length} chars) | model=${usedModel} | extract=${extractMs}ms | gemini=${Date.now() - geminiStartedAt}ms`
      );
    } catch (fallbackErr) {
      const fallbackClassified = classifyGeminiError(fallbackErr, "analyzing your resume");
      console.info(
        `[ResumeAnalyzer] Unavailable (${fileType}, ${clampedText.length} chars) | model=${usedModel} | extract=${extractMs}ms | gemini=${Date.now() - geminiStartedAt}ms | status=${fallbackClassified.statusCode}`
      );
      throw new ResumeProcessingError(
        fallbackClassified.message,
        fallbackClassified.statusCode
      );
    }
  }

  if (!rawJsonText) {
    throw new ResumeProcessingError(
      "Gemini returned an empty response while analyzing this resume.",
      502
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    throw new ResumeProcessingError(
      "Gemini returned malformed JSON that could not be parsed cleanly. Please try analyzing again.",
      502
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ResumeProcessingError(
      "Gemini returned an unexpected response structure.",
      502
    );
  }

  const analysis = normalizeAnalysisPayload(parsed as Record<string, unknown>);

  return {
    fileName: clampStr(params.fileName, 160) || `resume.${fileType}`,
    fileType,
    fileSizeBytes: buffer.length,
    extractedCharCount: extractedText.length,
    extractedTextPreview: extractedText.slice(0, 1200),
    model: usedModel,
    analysis,
  };
}

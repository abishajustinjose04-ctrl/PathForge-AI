import { auth } from "./firebase";
import type {
  AdmissionChatAnswerPayload,
  CareerAiExplanationPayload,
  InterviewAnswerEvaluationPayload,
  InterviewCategory,
  InterviewDifficulty,
  InterviewQuestionItem,
  LearningPreferences,
  MockInterviewReport,
  MockInterviewType,
  ResumeAnalyzeResponse,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapSkillGapSummary,
  RoadmapStage,
  ServerHealthStatus,
  StudentProfile,
} from "../types/domain";

async function getFirebaseAuthToken(): Promise<string> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error("Please sign in with Google before calling AI features.");
  }
  return currentUser.getIdToken();
}

async function buildAuthorizedJsonHeaders(): Promise<Record<string, string>> {
  const token = await getFirebaseAuthToken();
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export interface GenerateLearningRoadmapClientPayload {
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

export interface GenerateLearningRoadmapClientResponse {
  roadmap: {
    title: string;
    stages: RoadmapStage[];
    milestones: RoadmapMilestone[];
    resourceIds: string[];
    portfolioCapstone: RoadmapPortfolioCapstone;
    totalEstimatedWeeks: number;
    totalEstimatedHours: number;
  };
  generationMode: "gemini" | "deterministic";
  modelUsed: string;
  fallbackReason?: string;
}

export async function generateLearningRoadmap(
  payload: GenerateLearningRoadmapClientPayload
): Promise<GenerateLearningRoadmapClientResponse> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/roadmap/generate", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    GenerateLearningRoadmapClientResponse
  > & { error?: string };

  if (!response.ok || !data.roadmap) {
    throw new Error(data.error || `Roadmap generation failed (${response.status})`);
  }

  return data as GenerateLearningRoadmapClientResponse;
}


export const MAX_RESUME_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  const response = await fetch("/api/health", {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Server health check failed (${response.status})`);
  }

  return (await response.json()) as ServerHealthStatus;
}

export async function generateServerAiResponse(params: {
  prompt: string;
  systemInstruction?: string;
}): Promise<{ text: string; model: string }> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers,
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    model?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `AI request failed (${response.status})`);
  }

  return {
    text: payload.text ?? "",
    model: payload.model ?? "gemini-4-hydrogen",
  };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Could not read resume file contents."));
        return;
      }
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => {
      reject(new Error("Failed to read the selected file from disk."));
    };
    reader.readAsDataURL(file);
  });
}

export type ResumeApiErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "GATEWAY_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "UNPROCESSABLE_DOCUMENT"
  | "AUTH_ERROR"
  | "VALIDATION_ERROR"
  | "NETWORK_ERROR"
  | "UNKNOWN";

export class ResumeApiError extends Error {
  status: number;
  code: ResumeApiErrorCode;
  retryable: boolean;

  constructor(
    message: string,
    status: number,
    code: ResumeApiErrorCode,
    retryable = false
  ) {
    super(message);
    this.name = "ResumeApiError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

function classifyResumeHttpError(status: number, serverMessage: string): ResumeApiError {
  const cleanServerMsg = serverMessage.trim();

  if (status === 429) {
    return new ResumeApiError(
      cleanServerMsg ||
        "Rate limit or Gemini API quota exceeded. Please wait a moment and try again.",
      429,
      "RATE_LIMITED",
      true
    );
  }

  if (status === 503) {
    return new ResumeApiError(
      cleanServerMsg ||
        "Gemini AI service is temporarily unavailable due to high demand. Please try again shortly.",
      503,
      "SERVICE_UNAVAILABLE",
      true
    );
  }

  if (status === 504) {
    return new ResumeApiError(
      cleanServerMsg ||
        "Resume analysis timed out before completion. Please try again.",
      504,
      "TIMEOUT",
      true
    );
  }

  if (status === 500 || status === 502) {
    return new ResumeApiError(
      cleanServerMsg ||
        `Upstream AI service returned an error (HTTP ${status}). Please try again.`,
      status,
      "GATEWAY_ERROR",
      true
    );
  }

  if (status === 401 || status === 403) {
    return new ResumeApiError(
      cleanServerMsg ||
        "Authentication session expired or email is not verified. Please sign in again.",
      status,
      "AUTH_ERROR",
      false
    );
  }

  if (status === 413) {
    return new ResumeApiError(
      cleanServerMsg || "Uploaded resume exceeds the 5 MB file size limit.",
      413,
      "PAYLOAD_TOO_LARGE",
      false
    );
  }

  if (status === 422) {
    return new ResumeApiError(
      cleanServerMsg ||
        "Could not extract readable text from this file. Upload a text-based PDF or DOCX document.",
      422,
      "UNPROCESSABLE_DOCUMENT",
      false
    );
  }

  if (status === 400) {
    return new ResumeApiError(
      cleanServerMsg || "Invalid resume upload request.",
      400,
      "VALIDATION_ERROR",
      false
    );
  }

  return new ResumeApiError(
    cleanServerMsg || `Resume analysis failed (HTTP ${status}).`,
    status,
    "UNKNOWN",
    status >= 500
  );
}

const RESUME_CLIENT_XHR_TIMEOUT_MS = 110_000;

export async function analyzeResumeFile(params: {
  file: File;
  targetRole?: string;
  studentContext?: string;
  onUploadProgress?: (percentage: number) => void;
}): Promise<ResumeAnalyzeResponse> {
  const { file, targetRole, studentContext, onUploadProgress } = params;

  if (file.size === 0) {
    throw new ResumeApiError("The selected file is empty.", 400, "VALIDATION_ERROR", false);
  }
  if (file.size > MAX_RESUME_UPLOAD_BYTES) {
    throw new ResumeApiError(
      "File exceeds the 5 MB upload limit.",
      413,
      "PAYLOAD_TOO_LARGE",
      false
    );
  }

  const token = await getFirebaseAuthToken();
  const fileBase64 = await readFileAsBase64(file);
  const body = JSON.stringify({
    fileName: file.name,
    mimeType: file.type,
    fileBase64,
    targetRole: targetRole?.trim() || undefined,
    studentContext: studentContext?.trim() || undefined,
  });

  return new Promise<ResumeAnalyzeResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/resume/analyze");
    xhr.timeout = RESUME_CLIENT_XHR_TIMEOUT_MS;
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onUploadProgress?.(pct);
      }
    };

    xhr.onload = () => {
      onUploadProgress?.(100);
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(xhr.responseText || "{}") as Record<string, unknown>;
      } catch {
        parsed = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed as unknown as ResumeAnalyzeResponse);
      } else {
        const serverErr =
          typeof parsed.error === "string" && parsed.error.trim()
            ? parsed.error
            : "";
        reject(classifyResumeHttpError(xhr.status, serverErr));
      }
    };

    xhr.ontimeout = () => {
      reject(
        new ResumeApiError(
          "The resume analysis request timed out waiting for a server response. Please try again.",
          504,
          "TIMEOUT",
          true
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new ResumeApiError(
          "Network error while uploading resume for analysis. Please check your connection and try again.",
          0,
          "NETWORK_ERROR",
          true
        )
      );
    };

    xhr.send(body);
  });
}

export interface CareerExplainClientPayload {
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
  topMatches: Array<{
    title: string;
    compatibilityScore: number;
    matchLevel: string;
    matchedRequiredSkills: string[];
    matchedOptionalSkills: string[];
    missingSkills: string[];
    academicAlignmentSummary: string;
    softSkillAlignmentSummary: string;
    interestAlignmentSummary: string;
  }>;
}

export async function explainCareerRecommendations(
  payload: CareerExplainClientPayload
): Promise<CareerAiExplanationPayload> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/career/explain", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<CareerAiExplanationPayload> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Career AI explanation failed (${response.status})`);
  }

  return data as CareerAiExplanationPayload;
}

export class AdmissionApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AdmissionApiError";
    this.status = status;
  }
}

export interface AdmissionAskClientPayload {
  question: string;
  studentContext?: string;
  conversationHistory?: Array<{ role: "student" | "assistant"; text: string }>;
}

export async function askAdmissionQuestion(
  payload: AdmissionAskClientPayload
): Promise<AdmissionChatAnswerPayload> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/admission/ask", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<AdmissionChatAnswerPayload> & {
    error?: string;
  };

  if (!response.ok) {
    throw new AdmissionApiError(
      data.error || `Admission assistant request failed (${response.status})`,
      response.status
    );
  }

  if (!data.answerSummary) {
    throw new AdmissionApiError(
      "The admission assistant returned an empty answer. Please try again.",
      502
    );
  }

  return {
    answerSummary: data.answerSummary,
    keyPoints: data.keyPoints ?? [],
    verifiedInformation: data.verifiedInformation ?? [],
    generalGuidance: data.generalGuidance ?? [],
    actionSteps: data.actionSteps ?? [],
    uncertaintyNote: data.uncertaintyNote ?? "",
    model: data.model ?? "gemini",
    generationMode: data.generationMode === "gemini" ? "gemini" : "deterministic_fallback",
    matchedFaqIds: data.matchedFaqIds ?? [],
    followUpSuggestions: data.followUpSuggestions ?? [],
  } satisfies AdmissionChatAnswerPayload;
}

export class InterviewApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "InterviewApiError";
    this.status = status;
  }
}

export interface GenerateInterviewQuestionsClientPayload {
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  targetRole: string;
  count: number;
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

export interface GenerateInterviewQuestionsClientResponse {
  questions: InterviewQuestionItem[];
  generationMode: "gemini";
  modelUsed: string;
}

export async function generateInterviewQuestionsApi(
  payload: GenerateInterviewQuestionsClientPayload
): Promise<GenerateInterviewQuestionsClientResponse> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/interview/generate-questions", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    GenerateInterviewQuestionsClientResponse
  > & { error?: string };

  if (!response.ok || !Array.isArray(data.questions)) {
    throw new InterviewApiError(
      data.error || `Interview question generation failed (${response.status})`,
      response.status
    );
  }

  return data as GenerateInterviewQuestionsClientResponse;
}

export interface EvaluateInterviewAnswerClientPayload {
  questionText: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  targetRole?: string;
  studentAnswer: string;
  studentContext?: string;
}

export async function evaluateInterviewAnswerApi(
  payload: EvaluateInterviewAnswerClientPayload
): Promise<InterviewAnswerEvaluationPayload> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/interview/evaluate-answer", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    InterviewAnswerEvaluationPayload
  > & { error?: string };

  if (!response.ok || !data.evaluationMode) {
    throw new InterviewApiError(
      data.error || `Answer evaluation failed (${response.status})`,
      response.status
    );
  }

  return data as InterviewAnswerEvaluationPayload;
}

export interface GenerateMockFollowUpClientPayload {
  targetRole: string;
  interviewType: MockInterviewType;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  previousQuestion: string;
  previousAnswer: string;
  recentTurns?: Array<{ questionText: string; studentAnswer: string }>;
}

export interface GenerateMockFollowUpClientResponse {
  followUpQuestion: string;
  focusTopic: string;
  generationMode: "gemini";
  modelUsed: string;
}

export async function generateMockFollowUpApi(
  payload: GenerateMockFollowUpClientPayload
): Promise<GenerateMockFollowUpClientResponse> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/interview/mock-followup", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<
    GenerateMockFollowUpClientResponse
  > & { error?: string };

  if (!response.ok || !data.followUpQuestion) {
    throw new InterviewApiError(
      data.error || `Mock follow-up generation failed (${response.status})`,
      response.status
    );
  }

  return data as GenerateMockFollowUpClientResponse;
}

export interface GenerateMockReportClientPayload {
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

export async function generateMockInterviewReportApi(
  payload: GenerateMockReportClientPayload
): Promise<MockInterviewReport> {
  const headers = await buildAuthorizedJsonHeaders();
  const response = await fetch("/api/interview/mock-report", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<MockInterviewReport> & {
    error?: string;
  };

  if (!response.ok || !data.summary) {
    throw new InterviewApiError(
      data.error || `Mock interview report generation failed (${response.status})`,
      response.status
    );
  }

  return data as MockInterviewReport;
}





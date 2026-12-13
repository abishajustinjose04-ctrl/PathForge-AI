import type {
  AdmissionChatAnswerPayload,
  CareerAiExplanationPayload,
  LearningPreferences,
  ResumeAnalyzeResponse,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapSkillGapSummary,
  RoadmapStage,
  ServerHealthStatus,
  StudentProfile,
} from "../types/domain";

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
  const response = await fetch("/api/roadmap/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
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
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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

export async function analyzeResumeFile(params: {
  file: File;
  targetRole?: string;
  studentContext?: string;
  onUploadProgress?: (percentage: number) => void;
}): Promise<ResumeAnalyzeResponse> {
  const { file, targetRole, studentContext, onUploadProgress } = params;

  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }
  if (file.size > MAX_RESUME_UPLOAD_BYTES) {
    throw new Error("File exceeds the 5 MB upload limit.");
  }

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
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.setRequestHeader("Accept", "application/json");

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
        const errMsg =
          typeof parsed.error === "string" && parsed.error.trim()
            ? parsed.error
            : `Resume analysis failed (HTTP ${xhr.status}).`;
        reject(new Error(errMsg));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading resume for analysis."));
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
  const response = await fetch("/api/career/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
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

export interface AdmissionAskClientPayload {
  question: string;
  studentContext?: string;
}

export async function askAdmissionQuestion(
  payload: AdmissionAskClientPayload
): Promise<AdmissionChatAnswerPayload> {
  const response = await fetch("/api/admission/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<AdmissionChatAnswerPayload> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Admission assistant request failed (${response.status})`);
  }

  if (!data.answerSummary) {
    throw new Error("The admission assistant returned an empty answer. Please try again.");
  }

  return {
    answerSummary: data.answerSummary,
    keyPoints: data.keyPoints ?? [],
    verifiedInformation: data.verifiedInformation ?? [],
    generalGuidance: data.generalGuidance ?? [],
    actionSteps: data.actionSteps ?? [],
    uncertaintyNote: data.uncertaintyNote ?? "",
    model: data.model ?? "gemini",
  } satisfies AdmissionChatAnswerPayload;
}


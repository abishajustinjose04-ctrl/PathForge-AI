import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { VALIDATION_LIMITS } from "../config/navigation";
import type {
  AdmissionChatAnswerPayload,
  AdmissionChatMessage,
  AdmissionChecklistTask,
  AdmissionConversationTurn,
  AdmissionDocumentChecklistItem,
  AdmissionEligibilityEvaluation,
  AdmissionEligibilityInput,
  AdmissionProfileData,
  CareerAiExplanationPayload,
  CareerComponentAvailability,
  CareerComponentWeights,
  CareerRecommendationItem,
  CareerSourceSummary,
  CreateStudentInput,
  InterviewAnswerEvaluationPayload,
  InterviewCategory,
  InterviewDifficulty,
  InterviewGenerationMode,
  InterviewQuestionItem,
  LearningPreferences,
  MockInterviewReport,
  MockInterviewTurn,
  MockInterviewType,
  PracticeQuestionAttempt,
  ResumeAnalysisPayload,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapProgressSummary,
  RoadmapSkillGapSummary,
  RoadmapStage,
  StudentAdmissionChecklist,
  StudentAdmissionConversation,
  StudentAdmissionEligibilityCheck,
  StudentAdmissionSession,
  StudentAssessment,
  StudentAssessmentInput,
  StudentCareerRecommendation,
  StudentInterviewEvaluation,
  StudentInterviewPracticeSession,
  StudentInterviewQuestionSet,
  StudentLearningRoadmap,
  StudentMockInterview,
  StudentResumeAnalysis,
  UpdateStudentInput,
  UserProfile,
  SkillAssessmentRecord,
  SkillProofStatus,
} from "../types/domain";
import { OperationType } from "../types/firebase";
import { auth, db, FIREBASE_RUNTIME_TARGET, handleFirestoreError } from "./firebase";

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
}

function validateAssessmentInput(input: StudentAssessmentInput): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.assessmentDate)) {
    throw new Error("Assessment date must be in YYYY-MM-DD format.");
  }
  if (
    !Number.isFinite(input.attendancePercentage) ||
    input.attendancePercentage < 0 ||
    input.attendancePercentage > 100
  ) {
    throw new Error("Attendance percentage must be between 0 and 100.");
  }
  if (
    !Number.isFinite(input.internalMaxMarks) ||
    input.internalMaxMarks <= 0 ||
    input.internalMaxMarks > 1000
  ) {
    throw new Error("Internal exam maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.internalMarks) ||
    input.internalMarks < 0 ||
    input.internalMarks > input.internalMaxMarks
  ) {
    throw new Error(
      `Internal exam marks must be between 0 and ${input.internalMaxMarks}.`
    );
  }
  if (
    !Number.isFinite(input.assignmentMaxMarks) ||
    input.assignmentMaxMarks <= 0 ||
    input.assignmentMaxMarks > 1000
  ) {
    throw new Error("Assignment maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.assignmentMarks) ||
    input.assignmentMarks < 0 ||
    input.assignmentMarks > input.assignmentMaxMarks
  ) {
    throw new Error(
      `Assignment marks must be between 0 and ${input.assignmentMaxMarks}.`
    );
  }
  if (
    !Number.isFinite(input.studyHoursPerWeek) ||
    input.studyHoursPerWeek < 0 ||
    input.studyHoursPerWeek > 168
  ) {
    throw new Error("Study hours per week must be between 0 and 168.");
  }
  if (
    !Number.isFinite(input.previousExamMaxMarks) ||
    input.previousExamMaxMarks <= 0 ||
    input.previousExamMaxMarks > 1000
  ) {
    throw new Error("Previous exam maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.previousExamMarks) ||
    input.previousExamMarks < 0 ||
    input.previousExamMarks > input.previousExamMaxMarks
  ) {
    throw new Error(
      `Previous exam marks must be between 0 and ${input.previousExamMaxMarks}.`
    );
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampString(
      user.displayName || user.email?.split("@")[0] || "PathForge User",
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );
    const email = clampString(user.email || "", VALIDATION_LIMITS.EMAIL_MAX);
    const photoURL = clampString(user.photoURL || "", 500);

    await setDoc(ref, {
      uid: user.uid,
      displayName,
      email,
      ...(photoURL ? { photoURL } : {}),
      workspaceMode: "counselor",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createStudentRecord(
  ownerId: string,
  input: CreateStudentInput
): Promise<string> {
  const path = "students";
  const fullName = clampString(input.fullName, VALIDATION_LIMITS.STUDENT_NAME_MAX);
  if (!fullName) {
    throw new Error("Student full name is required.");
  }

  const email = clampString(input.email, VALIDATION_LIMITS.EMAIL_MAX);
  const majorOrTrack = clampString(input.majorOrTrack, VALIDATION_LIMITS.MAJOR_MAX);
  const targetGoal = clampString(input.targetGoal, VALIDATION_LIMITS.TARGET_GOAL_MAX);

  try {
    const docRef = await addDoc(collection(db, path), {
      ownerId,
      fullName,
      ...(email ? { email } : {}),
      academicLevel: input.academicLevel,
      ...(majorOrTrack ? { majorOrTrack } : {}),
      ...(targetGoal ? { targetGoal } : {}),
      status: input.status ?? "active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentRecord(
  studentId: string,
  input: UpdateStudentInput
): Promise<void> {
  if (!studentId) {
    throw new Error("Student ID is required to update a record.");
  }
  const fullName = clampString(input.fullName, VALIDATION_LIMITS.STUDENT_NAME_MAX);
  if (!fullName) {
    throw new Error("Student full name is required.");
  }

  const email = clampString(input.email, VALIDATION_LIMITS.EMAIL_MAX);
  const majorOrTrack = clampString(input.majorOrTrack, VALIDATION_LIMITS.MAJOR_MAX);
  const targetGoal = clampString(input.targetGoal, VALIDATION_LIMITS.TARGET_GOAL_MAX);

  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      fullName,
      email: email ? email : deleteField(),
      academicLevel: input.academicLevel,
      majorOrTrack: majorOrTrack ? majorOrTrack : deleteField(),
      targetGoal: targetGoal ? targetGoal : deleteField(),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentCareerInterests(
  studentId: string,
  interests: string[]
): Promise<void> {
  if (!studentId) {
    throw new Error("Student ID is required to update career interests.");
  }
  const seen = new Set<string>();
  const sanitized: string[] = [];
  for (const item of interests) {
    const cleaned = clampString(item, 60);
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      sanitized.push(cleaned);
      if (sanitized.length >= 12) break;
    }
  }

  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      careerInterests: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeLearningPreferences(prefs: LearningPreferences): LearningPreferences {
  const learningLevel =
    prefs.learningLevel === "Intermediate" || prefs.learningLevel === "Advanced"
      ? prefs.learningLevel
      : "Beginner";
  const learningPreference =
    prefs.learningPreference === "documentation" ||
    prefs.learningPreference === "video" ||
    prefs.learningPreference === "hands_on"
      ? prefs.learningPreference
      : "mixed";
  const preferredCareerId = clampString(prefs.preferredCareerId, 80);

  return {
    learningLevel,
    weeklyHours: Math.min(80, Math.max(1, Math.round(Number(prefs.weeklyHours) || 10))),
    targetWeeks: Math.min(52, Math.max(2, Math.round(Number(prefs.targetWeeks) || 12))),
    learningPreference,
    ...(preferredCareerId ? { preferredCareerId } : {}),
  };
}

export async function updateStudentLearningPreferences(
  studentId: string,
  preferences: LearningPreferences
): Promise<void> {
  if (!studentId) {
    throw new Error("Student ID is required to save learning preferences.");
  }

  const sanitized = sanitizeLearningPreferences(preferences);
  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      learningPreferences: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      status: "archived",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      status: "active",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listStudentAssessments(
  ownerId: string,
  studentId: string
): Promise<StudentAssessment[]> {
  const path = `students/${studentId}/assessments`;
  try {
    const q = query(
      collection(db, "students", studentId, "assessments"),
      where("ownerId", "==", ownerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentAssessment, "id">),
      }))
      .sort((a, b) => {
        const dateDiff = b.assessmentDate.localeCompare(a.assessmentDate);
        if (dateDiff !== 0) return dateDiff;
        return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssessmentRecord(
  ownerId: string,
  studentId: string,
  input: StudentAssessmentInput
): Promise<string> {
  if (!studentId) {
    throw new Error("A student must be selected to save an assessment.");
  }
  validateAssessmentInput(input);

  const notes = clampString(input.notes, VALIDATION_LIMITS.ASSESSMENT_NOTES_MAX);
  const path = `students/${studentId}/assessments`;

  try {
    const docRef = await addDoc(collection(db, "students", studentId, "assessments"), {
      ownerId,
      studentId,
      assessmentDate: input.assessmentDate,
      attendancePercentage: Number(input.attendancePercentage),
      internalMarks: Number(input.internalMarks),
      internalMaxMarks: Number(input.internalMaxMarks),
      assignmentMarks: Number(input.assignmentMarks),
      assignmentMaxMarks: Number(input.assignmentMaxMarks),
      studyHoursPerWeek: Number(input.studyHoursPerWeek),
      previousExamMarks: Number(input.previousExamMarks),
      previousExamMaxMarks: Number(input.previousExamMaxMarks),
      ...(notes ? { notes } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssessmentRecord(
  studentId: string,
  assessmentId: string,
  input: StudentAssessmentInput
): Promise<void> {
  if (!studentId || !assessmentId) {
    throw new Error("Student ID and assessment ID are required.");
  }
  validateAssessmentInput(input);

  const notes = clampString(input.notes, VALIDATION_LIMITS.ASSESSMENT_NOTES_MAX);
  const path = `students/${studentId}/assessments/${assessmentId}`;

  try {
    await updateDoc(doc(db, "students", studentId, "assessments", assessmentId), {
      assessmentDate: input.assessmentDate,
      attendancePercentage: Number(input.attendancePercentage),
      internalMarks: Number(input.internalMarks),
      internalMaxMarks: Number(input.internalMaxMarks),
      assignmentMarks: Number(input.assignmentMarks),
      assignmentMaxMarks: Number(input.assignmentMaxMarks),
      studyHoursPerWeek: Number(input.studyHoursPerWeek),
      previousExamMarks: Number(input.previousExamMarks),
      previousExamMaxMarks: Number(input.previousExamMaxMarks),
      notes: notes ? notes : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssessmentRecord(
  studentId: string,
  assessmentId: string
): Promise<void> {
  const path = `students/${studentId}/assessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "assessments", assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateResumeAnalysisInput {
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  extractedCharCount: number;
  targetRole?: string;
  analysis: ResumeAnalysisPayload;
}

export async function listStudentResumeAnalyses(
  ownerId: string,
  studentId: string
): Promise<StudentResumeAnalysis[]> {
  const path = `students/${studentId}/resumeAnalyses`;
  try {
    const q = query(
      collection(db, "students", studentId, "resumeAnalyses"),
      where("ownerId", "==", ownerId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentResumeAnalysis, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createResumeAnalysisRecord(
  ownerId: string,
  studentId: string,
  input: CreateResumeAnalysisInput
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save a resume analysis.");
  }

  const fileName = clampString(input.fileName, 160) || `resume.${input.fileType}`;
  const targetRole = clampString(input.targetRole, 160);
  const overallSummary =
    clampString(input.analysis.overallSummary, 2000) ||
    "Resume extracted and analyzed.";
  const profile = {
    fullName: clampString(input.analysis.profile.fullName, 160),
    email: clampString(input.analysis.profile.email, 160),
    phone: clampString(input.analysis.profile.phone, 60),
    location: clampString(input.analysis.profile.location, 160),
    links: (input.analysis.profile.links ?? [])
      .slice(0, 10)
      .map((l) => clampString(l, 240))
      .filter(Boolean),
  };

  const path = `students/${studentId}/resumeAnalyses`;
  try {
    const docRef = await addDoc(collection(db, "students", studentId, "resumeAnalyses"), {
      ownerId,
      studentId,
      fileName,
      fileType: input.fileType,
      fileSizeBytes: Math.min(5242880, Math.max(1, Number(input.fileSizeBytes))),
      extractedCharCount: Math.min(200000, Math.max(1, Number(input.extractedCharCount))),
      ...(targetRole ? { targetRole } : {}),
      overallSummary,
      profile,
      education: (input.analysis.education ?? []).slice(0, 12),
      technicalSkills: (input.analysis.technicalSkills ?? []).slice(0, 40),
      softSkills: (input.analysis.softSkills ?? []).slice(0, 25),
      flatSkills: (input.analysis.flatSkills ?? [])
        .slice(0, 65)
        .map((s) => clampString(s, 80))
        .filter(Boolean),
      skillCategories: (input.analysis.skillCategories ?? []).slice(0, 12),
      projects: (input.analysis.projects ?? []).slice(0, 15),
      workExperience: (input.analysis.workExperience ?? []).slice(0, 15),
      certifications: (input.analysis.certifications ?? [])
        .slice(0, 20)
        .map((c) => clampString(c, 160))
        .filter(Boolean),
      achievements: (input.analysis.achievements ?? [])
        .slice(0, 20)
        .map((a) => clampString(a, 240))
        .filter(Boolean),
      strengths: (input.analysis.strengths ?? []).slice(0, 12),
      missingOrUnderrepresentedSkills: (
        input.analysis.missingOrUnderrepresentedSkills ?? []
      ).slice(0, 15),
      recommendations: (input.analysis.recommendations ?? []).slice(0, 15),
      formattingAndContentIssues: (
        input.analysis.formattingAndContentIssues ?? []
      ).slice(0, 15),
      missingInformation: (input.analysis.missingInformation ?? [])
        .slice(0, 15)
        .map((m) => clampString(m, 200))
        .filter(Boolean),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResumeAnalysisRecord(
  studentId: string,
  analysisId: string
): Promise<void> {
  const path = `students/${studentId}/resumeAnalyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "resumeAnalyses", analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateCareerRecommendationInput {
  sourceSummary: CareerSourceSummary;
  studentInterests: string[];
  activeWeights: CareerComponentWeights;
  availableComponents: CareerComponentAvailability;
  methodologyNote: string;
  topCareerId: string;
  recommendations: CareerRecommendationItem[];
  aiExplanation?: CareerAiExplanationPayload;
}

export async function listStudentCareerRecommendations(
  ownerId: string,
  studentId: string
): Promise<StudentCareerRecommendation[]> {
  const path = `students/${studentId}/careerRecommendations`;
  try {
    const q = query(
      collection(db, "students", studentId, "careerRecommendations"),
      where("ownerId", "==", ownerId),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentCareerRecommendation, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCareerRecommendationRecord(
  ownerId: string,
  studentId: string,
  input: CreateCareerRecommendationInput
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save career recommendations.");
  }

  const topCareerId = clampString(input.topCareerId, 80) || "unknown";
  const methodologyNote =
    clampString(input.methodologyNote, 800) ||
    "Deterministic weighted Career Compatibility evaluation.";

  const sanitizedInterests = input.studentInterests
    .slice(0, 12)
    .map((s) => clampString(s, 60))
    .filter(Boolean);

  const sanitizedRecs = input.recommendations.slice(0, 12);
  if (sanitizedRecs.length === 0) {
    throw new Error("At least one career recommendation item is required.");
  }

  const sourceSummary: CareerSourceSummary = {
    hasResume: Boolean(input.sourceSummary.hasResume),
    resumeAnalysisId: clampString(input.sourceSummary.resumeAnalysisId, 128),
    resumeFileName: clampString(input.sourceSummary.resumeFileName, 160),
    technicalSkillCount: Math.min(100, Math.max(0, Number(input.sourceSummary.technicalSkillCount || 0))),
    softSkillCount: Math.min(100, Math.max(0, Number(input.sourceSummary.softSkillCount || 0))),
    hasAssessment: Boolean(input.sourceSummary.hasAssessment),
    assessmentId: clampString(input.sourceSummary.assessmentId, 128),
    assessmentDate: clampString(input.sourceSummary.assessmentDate, 20),
    academicApi:
      typeof input.sourceSummary.academicApi === "number"
        ? Math.min(100, Math.max(0, input.sourceSummary.academicApi))
        : null,
    hasAcademicProfile: Boolean(input.sourceSummary.hasAcademicProfile),
    academicTrackSummary: clampString(input.sourceSummary.academicTrackSummary, 240),
    hasInterests: Boolean(input.sourceSummary.hasInterests),
  };

  const path = `students/${studentId}/careerRecommendations`;
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "careerRecommendations"),
      {
        ownerId,
        studentId,
        sourceSummary,
        studentInterests: sanitizedInterests,
        activeWeights: input.activeWeights,
        availableComponents: input.availableComponents,
        methodologyNote,
        topCareerId,
        recommendations: sanitizedRecs,
        ...(input.aiExplanation ? { aiExplanation: input.aiExplanation } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function attachCareerAiExplanationRecord(
  studentId: string,
  recommendationId: string,
  aiExplanation: CareerAiExplanationPayload
): Promise<void> {
  if (!studentId || !recommendationId) {
    throw new Error("Student ID and recommendation ID are required.");
  }
  const path = `students/${studentId}/careerRecommendations/${recommendationId}`;
  try {
    await updateDoc(
      doc(db, "students", studentId, "careerRecommendations", recommendationId),
      {
        aiExplanation,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCareerRecommendationRecord(
  studentId: string,
  recommendationId: string
): Promise<void> {
  const path = `students/${studentId}/careerRecommendations/${recommendationId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "careerRecommendations", recommendationId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateLearningRoadmapInput {
  careerId: string;
  careerTitle: string;
  title: string;
  generationMode: "gemini" | "deterministic";
  modelUsed: string;
  preferences: LearningPreferences;
  skillGapSummary: RoadmapSkillGapSummary;
  stages: RoadmapStage[];
  milestones: RoadmapMilestone[];
  resourceIds: string[];
  portfolioCapstone: RoadmapPortfolioCapstone;
  totalEstimatedWeeks: number;
  totalEstimatedHours: number;
  progressSummary: RoadmapProgressSummary;
}

export interface UpdateLearningRoadmapProgressInput {
  milestones: RoadmapMilestone[];
  preferences: LearningPreferences;
  progressSummary: RoadmapProgressSummary;
  totalEstimatedWeeks: number;
  totalEstimatedHours: number;
}

function sanitizeProgressSummary(prog: RoadmapProgressSummary): RoadmapProgressSummary {
  const totalMilestones = Math.min(30, Math.max(1, Number(prog.totalMilestones) || 1));
  const completedMilestones = Math.min(
    totalMilestones,
    Math.max(0, Number(prog.completedMilestones) || 0)
  );
  const inProgressMilestones = Math.min(
    totalMilestones,
    Math.max(0, Number(prog.inProgressMilestones) || 0)
  );
  const remainingMilestones = Math.min(
    totalMilestones,
    Math.max(0, Number(prog.remainingMilestones) || 0)
  );

  return {
    totalMilestones,
    completedMilestones,
    inProgressMilestones,
    remainingMilestones,
    completionPercentage: Math.min(100, Math.max(0, Math.round(Number(prog.completionPercentage) || 0))),
    completedSkills: (prog.completedSkills ?? [])
      .slice(0, 50)
      .map((s) => clampString(s, 80))
      .filter(Boolean),
    remainingHours: Math.min(2000, Math.max(0, Math.round(Number(prog.remainingHours) || 0))),
    remainingWeeks: Math.min(200, Math.max(0, Math.round(Number(prog.remainingWeeks) || 0))),
  };
}

function sanitizeMilestones(milestones: RoadmapMilestone[]): RoadmapMilestone[] {
  return milestones.slice(0, 30).map((m, idx) => ({
    id: clampString(m.id, 40) || `ms-${idx + 1}`,
    stageId: clampString(m.stageId, 40) || "stage-1",
    weekLabel: clampString(m.weekLabel, 40) || `Milestone ${idx + 1}`,
    title: clampString(m.title, 160) || `Milestone ${idx + 1}`,
    objective: clampString(m.objective, 400) || "Complete learning milestone.",
    skillsCovered: (m.skillsCovered ?? [])
      .slice(0, 10)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    practicalExercises: (m.practicalExercises ?? [])
      .slice(0, 6)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    miniProject: clampString(m.miniProject, 300),
    completionCriteria: clampString(m.completionCriteria, 280),
    prerequisites: (m.prerequisites ?? [])
      .slice(0, 5)
      .map((s) => clampString(s, 180))
      .filter(Boolean),
    estimatedHours: Math.min(120, Math.max(1, Math.round(Number(m.estimatedHours) || 4))),
    resourceIds: (m.resourceIds ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    status:
      m.status === "completed" || m.status === "in_progress"
        ? m.status
        : "not_started",
    notes: clampString(m.notes, 1000),
    completedAtMs:
      typeof m.completedAtMs === "number" && Number.isFinite(m.completedAtMs)
        ? m.completedAtMs
        : null,
  }));
}

function sanitizeStages(stages: RoadmapStage[]): RoadmapStage[] {
  return stages.slice(0, 6).map((s, idx) => ({
    id: clampString(s.id, 40) || `stage-${idx + 1}`,
    stageNumber:
      typeof s.stageNumber === "number" && Number.isFinite(s.stageNumber)
        ? Math.min(6, Math.max(1, Math.round(s.stageNumber)))
        : idx + 1,
    title: clampString(s.title, 120) || `Stage ${idx + 1}`,
    focusSummary: clampString(s.focusSummary, 400) || "Progressive curriculum stage.",
    skillsCovered: (s.skillsCovered ?? [])
      .slice(0, 10)
      .map((sk) => clampString(sk, 60))
      .filter(Boolean),
    estimatedWeeks:
      typeof s.estimatedWeeks === "number" && Number.isFinite(s.estimatedWeeks)
        ? Math.min(52, Math.max(1, Math.round(s.estimatedWeeks)))
        : 2,
    completionCriteria:
      clampString(s.completionCriteria, 280) ||
      `Complete all milestones in Stage ${idx + 1}.`,
  }));
}

export async function listStudentLearningRoadmaps(
  ownerId: string,
  studentId: string
): Promise<StudentLearningRoadmap[]> {
  const path = `students/${studentId}/learningRoadmaps`;
  try {
    const q = query(
      collection(db, "students", studentId, "learningRoadmaps"),
      where("ownerId", "==", ownerId),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentLearningRoadmap, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface RoadmapRulesValidationCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface RoadmapRulesValidationResult {
  valid: boolean;
  failedChecks: string[];
  checks: RoadmapRulesValidationCheck[];
}

export interface ParentOwnershipDiagnostic {
  readable: boolean;
  exists: boolean | null;
  authUid: string | null;
  emailVerified: boolean | null;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  studentOwnerMatchesAuthUid: boolean | null;
  payloadOwnerMatchesAuthUid: boolean;
  studentId: string;
  readError?: string;
  payloadValidation?: RoadmapRulesValidationResult;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function isValidRulesId(val: unknown): val is string {
  return typeof val === "string" && val.length >= 1 && val.length <= 128 && VALID_ID_REGEX.test(val);
}

function isStringArrayBounded(arr: unknown, maxLen: number): boolean {
  if (!Array.isArray(arr) || arr.length > maxLen) return false;
  return arr.length === 0 || typeof arr[0] === "string";
}

export function validateLearningRoadmapPayload(
  payload: ReturnType<typeof buildLearningRoadmapWritePayload>,
  authUid: string | null,
  studentId: string,
  emailVerified: boolean | null
): RoadmapRulesValidationResult {
  const checks: RoadmapRulesValidationCheck[] = [];
  const push = (name: string, passed: boolean, detail?: string) => {
    checks.push({ name, passed, ...(detail ? { detail } : {}) });
  };

  push("isSignedIn", Boolean(authUid), authUid ? undefined : "No authenticated UID.");
  push(
    "isVerifiedUser (email_verified == true)",
    emailVerified === true,
    emailVerified === true
      ? undefined
      : `auth.currentUser.emailVerified is ${String(emailVerified)}`
  );
  push("isValidId(studentId)", isValidRulesId(studentId));
  push(
    "ownerId matches authUid",
    isValidRulesId(payload.ownerId) && Boolean(authUid) && payload.ownerId === authUid
  );
  push(
    "studentId matches path",
    isValidRulesId(payload.studentId) && payload.studentId === studentId
  );

  const expectedBaseKeys = [
    "ownerId",
    "studentId",
    "careerId",
    "careerTitle",
    "title",
    "generationMode",
    "modelUsed",
    "preferences",
    "skillGapSummary",
    "stages",
    "milestones",
    "resourceIds",
    "portfolioCapstone",
    "totalEstimatedWeeks",
    "totalEstimatedHours",
    "progressSummary",
  ];
  const actualKeys = Object.keys(payload);
  const missingKeys = expectedBaseKeys.filter((k) => !(k in payload));
  const extraKeys = actualKeys.filter((k) => !expectedBaseKeys.includes(k));
  push(
    "exact 18 document keys (16 payload + createdAt/updatedAt)",
    missingKeys.length === 0 && extraKeys.length === 0,
    missingKeys.length || extraKeys.length
      ? `missing=[${missingKeys.join(",")}] extra=[${extraKeys.join(",")}]`
      : undefined
  );

  push(
    "careerId / careerTitle / title / modelUsed lengths",
    typeof payload.careerId === "string" &&
      payload.careerId.length >= 1 &&
      payload.careerId.length <= 80 &&
      typeof payload.careerTitle === "string" &&
      payload.careerTitle.length >= 1 &&
      payload.careerTitle.length <= 120 &&
      typeof payload.title === "string" &&
      payload.title.length >= 1 &&
      payload.title.length <= 180 &&
      typeof payload.modelUsed === "string" &&
      payload.modelUsed.length >= 1 &&
      payload.modelUsed.length <= 80
  );
  push(
    "generationMode enum",
    payload.generationMode === "gemini" || payload.generationMode === "deterministic"
  );

  const prefs = payload.preferences;
  const prefsAllowedKeys = [
    "learningLevel",
    "weeklyHours",
    "targetWeeks",
    "learningPreference",
    "preferredCareerId",
  ];
  const prefsKeys = Object.keys(prefs);
  push(
    "isValidLearningPreferences",
    (prefs.learningLevel === "Beginner" ||
      prefs.learningLevel === "Intermediate" ||
      prefs.learningLevel === "Advanced") &&
      typeof prefs.weeklyHours === "number" &&
      prefs.weeklyHours >= 1 &&
      prefs.weeklyHours <= 80 &&
      typeof prefs.targetWeeks === "number" &&
      prefs.targetWeeks >= 2 &&
      prefs.targetWeeks <= 52 &&
      (prefs.learningPreference === "documentation" ||
        prefs.learningPreference === "video" ||
        prefs.learningPreference === "hands_on" ||
        prefs.learningPreference === "mixed") &&
      prefsKeys.every((k) => prefsAllowedKeys.includes(k)) &&
      (!("preferredCareerId" in prefs) ||
        (typeof prefs.preferredCareerId === "string" && prefs.preferredCareerId.length <= 80))
  );

  const gap = payload.skillGapSummary;
  push(
    "isValidRoadmapSkillGapSummary",
    isStringArrayBounded(gap.existingTechnicalSkills, 50) &&
      isStringArrayBounded(gap.existingSoftSkills, 30) &&
      isStringArrayBounded(gap.missingRequiredSkills, 30) &&
      isStringArrayBounded(gap.missingOptionalSkills, 30) &&
      (gap.compatibilityScore === null ||
        (typeof gap.compatibilityScore === "number" &&
          gap.compatibilityScore >= 0 &&
          gap.compatibilityScore <= 100)) &&
      typeof gap.dataSourcesSummary === "string" &&
      gap.dataSourcesSummary.length <= 500
  );

  push(
    "stages (1..6 maps) & milestones (1..30 maps) & resourceIds (<=30 strings)",
    Array.isArray(payload.stages) &&
      payload.stages.length >= 1 &&
      payload.stages.length <= 6 &&
      typeof payload.stages[0] === "object" &&
      payload.stages[0] !== null &&
      Array.isArray(payload.milestones) &&
      payload.milestones.length >= 1 &&
      payload.milestones.length <= 30 &&
      typeof payload.milestones[0] === "object" &&
      payload.milestones[0] !== null &&
      isStringArrayBounded(payload.resourceIds, 30)
  );

  const cap = payload.portfolioCapstone;
  push(
    "isValidRoadmapCapstone",
    typeof cap.title === "string" &&
      cap.title.length >= 1 &&
      cap.title.length <= 180 &&
      typeof cap.description === "string" &&
      cap.description.length >= 1 &&
      cap.description.length <= 1200 &&
      isStringArrayBounded(cap.deliverables, 10) &&
      isStringArrayBounded(cap.evaluationCriteria, 10) &&
      isStringArrayBounded(cap.skillsApplied, 20)
  );

  push(
    "totalEstimatedWeeks (1..104) & totalEstimatedHours (1..2000)",
    typeof payload.totalEstimatedWeeks === "number" &&
      payload.totalEstimatedWeeks >= 1 &&
      payload.totalEstimatedWeeks <= 104 &&
      typeof payload.totalEstimatedHours === "number" &&
      payload.totalEstimatedHours >= 1 &&
      payload.totalEstimatedHours <= 2000
  );

  const prog = payload.progressSummary;
  push(
    "isValidRoadmapProgress",
    typeof prog.totalMilestones === "number" &&
      prog.totalMilestones >= 1 &&
      prog.totalMilestones <= 30 &&
      typeof prog.completedMilestones === "number" &&
      prog.completedMilestones >= 0 &&
      prog.completedMilestones <= prog.totalMilestones &&
      typeof prog.inProgressMilestones === "number" &&
      prog.inProgressMilestones >= 0 &&
      prog.inProgressMilestones <= prog.totalMilestones &&
      typeof prog.remainingMilestones === "number" &&
      prog.remainingMilestones >= 0 &&
      prog.remainingMilestones <= prog.totalMilestones &&
      typeof prog.completionPercentage === "number" &&
      prog.completionPercentage >= 0 &&
      prog.completionPercentage <= 100 &&
      isStringArrayBounded(prog.completedSkills, 50) &&
      typeof prog.remainingHours === "number" &&
      prog.remainingHours >= 0 &&
      prog.remainingHours <= 2000 &&
      typeof prog.remainingWeeks === "number" &&
      prog.remainingWeeks >= 0 &&
      prog.remainingWeeks <= 200
  );

  const failedChecks = checks.filter((c) => !c.passed).map((c) => c.name);
  return {
    valid: failedChecks.length === 0,
    failedChecks,
    checks,
  };
}

export async function verifyParentStudentOwnership(
  studentId: string,
  payloadOwnerId: string,
  draftInput?: CreateLearningRoadmapInput
): Promise<ParentOwnershipDiagnostic> {
  const authUid = auth.currentUser?.uid ?? null;
  const emailVerified =
    auth.currentUser != null ? Boolean(auth.currentUser.emailVerified) : null;
  const payloadOwnerMatchesAuthUid = Boolean(authUid && payloadOwnerId === authUid);

  let payloadValidation: RoadmapRulesValidationResult | undefined;
  if (draftInput) {
    try {
      const built = buildLearningRoadmapWritePayload(
        payloadOwnerId || (authUid ?? ""),
        studentId,
        draftInput
      );
      payloadValidation = validateLearningRoadmapPayload(
        built,
        authUid,
        studentId,
        emailVerified
      );
    } catch (err) {
      payloadValidation = {
        valid: false,
        failedChecks: [err instanceof Error ? err.message : String(err)],
        checks: [
          {
            name: "buildLearningRoadmapWritePayload",
            passed: false,
            detail: err instanceof Error ? err.message : String(err),
          },
        ],
      };
    }
  }

  if (!studentId || !authUid) {
    return {
      readable: false,
      exists: null,
      authUid,
      emailVerified,
      firebaseProjectId: FIREBASE_RUNTIME_TARGET.projectId,
      firestoreDatabaseId: FIREBASE_RUNTIME_TARGET.firestoreDatabaseId,
      studentOwnerMatchesAuthUid: null,
      payloadOwnerMatchesAuthUid,
      studentId,
      readError: "Authenticated user or student ID is unavailable.",
      payloadValidation,
    };
  }

  try {
    const snap = await getDoc(doc(db, "students", studentId));
    if (!snap.exists()) {
      return {
        readable: true,
        exists: false,
        authUid,
        emailVerified,
        firebaseProjectId: FIREBASE_RUNTIME_TARGET.projectId,
        firestoreDatabaseId: FIREBASE_RUNTIME_TARGET.firestoreDatabaseId,
        studentOwnerMatchesAuthUid: false,
        payloadOwnerMatchesAuthUid,
        studentId,
        payloadValidation,
      };
    }

    const data = snap.data() as { ownerId?: unknown };
    const docOwnerId = typeof data.ownerId === "string" ? data.ownerId : null;
    return {
      readable: true,
      exists: true,
      authUid,
      emailVerified,
      firebaseProjectId: FIREBASE_RUNTIME_TARGET.projectId,
      firestoreDatabaseId: FIREBASE_RUNTIME_TARGET.firestoreDatabaseId,
      studentOwnerMatchesAuthUid: docOwnerId === authUid,
      payloadOwnerMatchesAuthUid,
      studentId,
      payloadValidation,
    };
  } catch (err) {
    return {
      readable: false,
      exists: null,
      authUid,
      emailVerified,
      firebaseProjectId: FIREBASE_RUNTIME_TARGET.projectId,
      firestoreDatabaseId: FIREBASE_RUNTIME_TARGET.firestoreDatabaseId,
      studentOwnerMatchesAuthUid: null,
      payloadOwnerMatchesAuthUid,
      studentId,
      readError: err instanceof Error ? err.message : String(err),
      payloadValidation,
    };
  }
}

export function buildLearningRoadmapWritePayload(
  ownerId: string,
  studentId: string,
  input: CreateLearningRoadmapInput
) {
  if (!studentId) {
    throw new Error("A student profile must be selected to save a learning roadmap.");
  }

  const sanitizedStages = sanitizeStages(input.stages ?? []);
  const sanitizedMilestones = sanitizeMilestones(input.milestones ?? []);
  if (sanitizedStages.length === 0 || sanitizedMilestones.length === 0) {
    throw new Error("A roadmap must include at least one stage and one milestone.");
  }

  const rawCompat = input.skillGapSummary.compatibilityScore;
  const sanitizedSkillGapSummary: RoadmapSkillGapSummary = {
    existingTechnicalSkills: (input.skillGapSummary.existingTechnicalSkills ?? [])
      .slice(0, 50)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    existingSoftSkills: (input.skillGapSummary.existingSoftSkills ?? [])
      .slice(0, 30)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    missingRequiredSkills: (input.skillGapSummary.missingRequiredSkills ?? [])
      .slice(0, 30)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    missingOptionalSkills: (input.skillGapSummary.missingOptionalSkills ?? [])
      .slice(0, 30)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    compatibilityScore:
      typeof rawCompat === "number" && Number.isFinite(rawCompat)
        ? Math.min(100, Math.max(0, rawCompat))
        : null,
    dataSourcesSummary: clampString(input.skillGapSummary.dataSourcesSummary, 500),
  };

  const sanitizedCapstone: RoadmapPortfolioCapstone = {
    title: clampString(input.portfolioCapstone.title, 180) || "Portfolio Capstone",
    description:
      clampString(input.portfolioCapstone.description, 1200) ||
      "End-to-end applied capstone project.",
    deliverables: (input.portfolioCapstone.deliverables ?? [])
      .slice(0, 10)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    evaluationCriteria: (input.portfolioCapstone.evaluationCriteria ?? [])
      .slice(0, 10)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    skillsApplied: (input.portfolioCapstone.skillsApplied ?? [])
      .slice(0, 20)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
  };

  const totalEstimatedWeeks = Number.isFinite(Number(input.totalEstimatedWeeks))
    ? Math.min(104, Math.max(1, Math.round(Number(input.totalEstimatedWeeks))))
    : 12;
  const totalEstimatedHours = Number.isFinite(Number(input.totalEstimatedHours))
    ? Math.min(2000, Math.max(1, Math.round(Number(input.totalEstimatedHours))))
    : 40;

  return {
    ownerId,
    studentId,
    careerId: clampString(input.careerId, 80) || "custom-career",
    careerTitle: clampString(input.careerTitle, 120) || "Career Path",
    title: clampString(input.title, 180) || "Personalized Learning Roadmap",
    generationMode: input.generationMode === "gemini" ? ("gemini" as const) : ("deterministic" as const),
    modelUsed: clampString(input.modelUsed, 80) || "deterministic-engine",
    preferences: sanitizeLearningPreferences(input.preferences),
    skillGapSummary: sanitizedSkillGapSummary,
    stages: sanitizedStages,
    milestones: sanitizedMilestones,
    resourceIds: (input.resourceIds ?? [])
      .slice(0, 30)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
    portfolioCapstone: sanitizedCapstone,
    totalEstimatedWeeks,
    totalEstimatedHours,
    progressSummary: sanitizeProgressSummary(input.progressSummary),
  };
}

export async function createLearningRoadmapRecord(
  ownerId: string,
  studentId: string,
  input: CreateLearningRoadmapInput
): Promise<string> {
  const payload = buildLearningRoadmapWritePayload(ownerId, studentId, input);
  const path = `students/${studentId}/learningRoadmaps`;
  try {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      throw new Error(
        "Google account email_verified is false; Firestore security rules require a verified email."
      );
    }
    const validation = validateLearningRoadmapPayload(
      payload,
      auth.currentUser?.uid ?? ownerId,
      studentId,
      auth.currentUser ? auth.currentUser.emailVerified : true
    );
    if (!validation.valid) {
      throw new Error(
        `Roadmap payload failed pre-flight schema validation: ${validation.failedChecks.join(", ")}`
      );
    }
    const docRef = await addDoc(collection(db, "students", studentId, "learningRoadmaps"), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLearningRoadmapProgressRecord(
  studentId: string,
  roadmapId: string,
  input: UpdateLearningRoadmapProgressInput
): Promise<void> {
  if (!studentId || !roadmapId) {
    throw new Error("Student ID and roadmap ID are required to update progress.");
  }

  const sanitizedMilestones = sanitizeMilestones(input.milestones ?? []);
  const totalEstimatedWeeks = Number.isFinite(Number(input.totalEstimatedWeeks))
    ? Math.min(104, Math.max(1, Math.round(Number(input.totalEstimatedWeeks))))
    : 12;
  const totalEstimatedHours = Number.isFinite(Number(input.totalEstimatedHours))
    ? Math.min(2000, Math.max(1, Math.round(Number(input.totalEstimatedHours))))
    : 40;
  const path = `students/${studentId}/learningRoadmaps/${roadmapId}`;

  try {
    await updateDoc(doc(db, "students", studentId, "learningRoadmaps", roadmapId), {
      milestones: sanitizedMilestones,
      preferences: sanitizeLearningPreferences(input.preferences),
      progressSummary: sanitizeProgressSummary(input.progressSummary),
      totalEstimatedWeeks,
      totalEstimatedHours,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLearningRoadmapRecord(
  studentId: string,
  roadmapId: string
): Promise<void> {
  const path = `students/${studentId}/learningRoadmaps/${roadmapId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "learningRoadmaps", roadmapId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const ADMISSION_SESSION_SUMMARY_MAX = 4000;

interface AdmissionSessionSnapshot {
  chatMessages: AdmissionChatMessage[];
  admissionProfile: AdmissionProfileData | null;
  checklistTasks: AdmissionChecklistTask[];
}

function sanitizeAdmissionMessages(
  messages: AdmissionChatMessage[]
): AdmissionChatMessage[] {
  return messages.slice(-20).map((m, idx) => ({
    id: clampString(m.id, 60) || `msg-${idx}`,
    role: m.role === "assistant" ? "assistant" : "student",
    question: clampString(m.question, 2000),
    answer: m.answer
      ? {
          answerSummary: clampString(m.answer.answerSummary, 3000),
          keyPoints: (m.answer.keyPoints ?? []).slice(0, 8).map((s) => clampString(s, 240)),
          verifiedInformation: (m.answer.verifiedInformation ?? [])
            .slice(0, 8)
            .map((s) => clampString(s, 240)),
          generalGuidance: (m.answer.generalGuidance ?? [])
            .slice(0, 8)
            .map((s) => clampString(s, 240)),
          actionSteps: (m.answer.actionSteps ?? []).slice(0, 6).map((s) => clampString(s, 240)),
          uncertaintyNote: clampString(m.answer.uncertaintyNote, 1000),
          model: clampString(m.answer.model, 80) || "gemini",
        }
      : undefined,
    askedAtMs:
      typeof m.askedAtMs === "number" && Number.isFinite(m.askedAtMs) ? m.askedAtMs : Date.now(),
  }));
}

function sanitizeAdmissionProfile(
  profile: AdmissionProfileData | null
): AdmissionProfileData | null {
  if (!profile) return null;
  return {
    preferredCourse: clampString(profile.preferredCourse, 120),
    qualification: clampString(profile.qualification, 120),
    academicMarks: clampString(profile.academicMarks, 60),
    locationPreferences: clampString(profile.locationPreferences, 160),
    admissionInterests: (profile.admissionInterests ?? [])
      .slice(0, 12)
      .map((s) => clampString(s, 60))
      .filter(Boolean),
  };
}

function sanitizeAdmissionTasks(
  tasks: AdmissionChecklistTask[]
): AdmissionChecklistTask[] {
  return tasks.slice(0, 30).map((t, idx) => ({
    id: clampString(t.id, 60) || `task-${idx}`,
    label: clampString(t.label, 200) || `Task ${idx + 1}`,
    category:
      t.category === "Exams & Scores" || t.category === "Applications" || t.category === "Follow-Up"
        ? t.category
        : "Documents",
    isGeneralGuidance: t.isGeneralGuidance !== false,
    status: t.status === "completed" ? "completed" : "pending",
  }));
}

function buildAdmissionSummary(data: AdmissionSessionSnapshot): string {
  // aiSessions rules permit only title/status/summary/updatedAt, so the full
  // admission workspace state is round-tripped as compact JSON inside summary.
  const snapshot = {
    v: 1,
    msgs: data.chatMessages.slice(-6).map((m) => ({
      r: m.role,
      q: m.question,
      a: m.answer
        ? {
            s: m.answer.answerSummary.slice(0, 900),
            k: m.answer.keyPoints.slice(0, 5),
            v: m.answer.verifiedInformation.slice(0, 4),
            g: m.answer.generalGuidance.slice(0, 4),
            n: m.answer.actionSteps.slice(0, 4),
            u: m.answer.uncertaintyNote.slice(0, 300),
            m: m.answer.model,
          }
        : undefined,
      t: m.askedAtMs,
    })),
    prof: data.admissionProfile ?? undefined,
    tasks: data.checklistTasks.map((t) => ({
      i: t.id,
      l: t.label,
      c: t.category,
      s: t.status,
    })),
  };

  let json = JSON.stringify(snapshot);
  if (json.length <= ADMISSION_SESSION_SUMMARY_MAX) {
    return json;
  }

  // Drop oldest messages one at a time until the snapshot fits
  const msgs = [...snapshot.msgs];
  while (json.length > ADMISSION_SESSION_SUMMARY_MAX && msgs.length > 0) {
    msgs.shift();
    json = JSON.stringify({ ...snapshot, msgs });
  }

  return json.slice(0, ADMISSION_SESSION_SUMMARY_MAX);
}

export function parseAdmissionSummary(
  summary: string
): AdmissionSessionSnapshot | null {
  if (!summary || !summary.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(summary) as {
      v?: number;
      msgs?: {
        r?: string;
        q?: string;
        a?: {
          s?: string;
          k?: string[];
          v?: string[];
          g?: string[];
          n?: string[];
          u?: string;
          m?: string;
        };
        t?: number;
      }[];
      prof?: AdmissionProfileData;
      tasks?: { i?: string; l?: string; c?: string; s?: string }[];
    };
    if (!parsed || parsed.v !== 1) return null;

    const chatMessages: AdmissionChatMessage[] = (parsed.msgs ?? [])
      .map((m, idx) => ({
        id: `msg-${idx}`,
        role: m.r === "assistant" ? ("assistant" as const) : ("student" as const),
        question: m.q,
        answer: m.a
          ? {
              answerSummary: m.a.s ?? "",
              keyPoints: m.a.k ?? [],
              verifiedInformation: m.a.v ?? [],
              generalGuidance: m.a.g ?? [],
              actionSteps: m.a.n ?? [],
              uncertaintyNote: m.a.u ?? "",
              model: m.a.m ?? "gemini",
            }
          : undefined,
        askedAtMs: m.t ?? Date.now(),
      }))
      .filter((m) => m.question || m.answer);

    const checklistTasks: AdmissionChecklistTask[] = (parsed.tasks ?? [])
      .filter((t) => t.i && t.l)
      .map((t) => ({
        id: t.i as string,
        label: t.l as string,
        category:
          t.c === "Exams & Scores" || t.c === "Applications" || t.c === "Follow-Up"
            ? t.c
            : "Documents",
        isGeneralGuidance: true,
        status: t.s === "completed" ? "completed" : "pending",
      }));

    return {
      chatMessages,
      admissionProfile: parsed.prof ?? null,
      checklistTasks,
    };
  } catch {
    return null;
  }
}

export async function listAdmissionSessions(
  ownerId: string,
  studentId: string
): Promise<StudentAdmissionSession[]> {
  const path = "aiSessions";
  try {
    const q = query(
      collection(db, "aiSessions"),
      where("ownerId", "==", ownerId),
      where("studentId", "==", studentId),
      where("module", "==", "admission"),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        const summary = typeof data.summary === "string" ? data.summary : "";
        const parsed = parseAdmissionSummary(summary);
        return {
          id: docSnap.id,
          ownerId,
          studentId,
          module: "admission" as const,
          title: clampString(String(data.title ?? "Admission Session"), 160),
          status:
            data.status === "archived" ? "archived" : data.status === "draft" ? "draft" : "completed",
          summary,
          chatMessages: parsed?.chatMessages ?? [],
          admissionProfile: parsed?.admissionProfile ?? null,
          checklistTasks: parsed?.checklistTasks ?? [],
          createdAt: data.createdAt as StudentAdmissionSession["createdAt"],
          updatedAt: data.updatedAt as StudentAdmissionSession["updatedAt"],
        } satisfies StudentAdmissionSession;
      })
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdmissionSessionRecord(
  ownerId: string,
  studentId: string,
  snapshot: AdmissionSessionSnapshot,
  title: string
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save admission sessions.");
  }

  const path = "aiSessions";
  try {
    const docRef = await addDoc(collection(db, "aiSessions"), {
      ownerId,
      studentId,
      module: "admission",
      title: clampString(title, 160) || "Admission Session",
      status: "completed",
      summary: buildAdmissionSummary(snapshot),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdmissionSessionRecord(
  sessionId: string,
  snapshot: AdmissionSessionSnapshot,
  title?: string
): Promise<void> {
  if (!sessionId) {
    throw new Error("Admission session ID is required to update a session.");
  }

  const path = `aiSessions/${sessionId}`;
  try {
    await updateDoc(doc(db, "aiSessions", sessionId), {
      ...(title ? { title: clampString(title, 160) || "Admission Session" } : {}),
      summary: buildAdmissionSummary(snapshot),
      status: "completed",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdmissionSessionRecord(sessionId: string): Promise<void> {
  const path = `aiSessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, "aiSessions", sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type { AdmissionSessionSnapshot };

// --- Admission Assistant Student Subcollections ---

function sanitizeAdmissionAnswerPayload(
  answer: AdmissionChatAnswerPayload | undefined
): Record<string, unknown> | undefined {
  if (!answer) return undefined;
  const payload: Record<string, unknown> = {
    answerSummary: clampString(answer.answerSummary, 3000) || "Admission guidance summary.",
    keyPoints: (answer.keyPoints ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    verifiedInformation: (answer.verifiedInformation ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    generalGuidance: (answer.generalGuidance ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    actionSteps: (answer.actionSteps ?? [])
      .slice(0, 6)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    uncertaintyNote: clampString(answer.uncertaintyNote, 1000),
    model: clampString(answer.model, 80) || "gemini",
  };
  if (answer.generationMode === "gemini" || answer.generationMode === "deterministic_fallback") {
    payload.generationMode = answer.generationMode;
  }
  if (Array.isArray(answer.matchedFaqIds) && answer.matchedFaqIds.length > 0) {
    payload.matchedFaqIds = answer.matchedFaqIds
      .slice(0, 8)
      .map((s) => clampString(s, 60))
      .filter(Boolean);
  }
  if (Array.isArray(answer.followUpSuggestions) && answer.followUpSuggestions.length > 0) {
    payload.followUpSuggestions = answer.followUpSuggestions
      .slice(0, 4)
      .map((s) => clampString(s, 140))
      .filter(Boolean);
  }
  if (typeof answer.fallbackReason === "string" && answer.fallbackReason.trim()) {
    payload.fallbackReason = clampString(answer.fallbackReason, 240);
  }
  return payload;
}

function sanitizeConversationTurns(turns: AdmissionConversationTurn[]): Record<string, unknown>[] {
  return turns.slice(-40).map((turn, idx) => {
    const cleanAnswer = sanitizeAdmissionAnswerPayload(turn.answer);
    const out: Record<string, unknown> = {
      id: clampString(turn.id, 60) || `turn-${idx + 1}`,
      role: turn.role === "assistant" ? "assistant" : "student",
      text: clampString(turn.text, 3000) || "Admission message",
      timestampMs:
        typeof turn.timestampMs === "number" && Number.isFinite(turn.timestampMs)
          ? turn.timestampMs
          : Date.now(),
    };
    if (cleanAnswer) {
      out.answer = cleanAnswer;
    }
    return out;
  });
}

export function buildAdmissionConversationPayload(
  ownerId: string,
  studentId: string,
  input: {
    title: string;
    messages: AdmissionConversationTurn[];
  }
) {
  const sanitizedMessages = sanitizeConversationTurns(input.messages);
  const lastTurn = sanitizedMessages[sanitizedMessages.length - 1];
  const lastPreview = clampString(
    typeof lastTurn?.text === "string" ? lastTurn.text : input.title,
    320
  );

  return {
    ownerId,
    studentId,
    title: clampString(input.title, 160) || "Admission Guidance Chat",
    messages: sanitizedMessages,
    messageCount: sanitizedMessages.length,
    lastMessagePreview: lastPreview,
  };
}

export async function listStudentAdmissionConversations(
  ownerId: string,
  studentId: string
): Promise<StudentAdmissionConversation[]> {
  const path = `students/${studentId}/admissionConversations`;
  try {
    const q = query(
      collection(db, "students", studentId, "admissionConversations"),
      where("ownerId", "==", ownerId),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentAdmissionConversation, "id">),
      }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdmissionConversationRecord(
  ownerId: string,
  studentId: string,
  input: { title: string; messages: AdmissionConversationTurn[] }
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save an admission conversation.");
  }
  const path = `students/${studentId}/admissionConversations`;
  const payload = buildAdmissionConversationPayload(ownerId, studentId, input);
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "admissionConversations"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdmissionConversationRecord(
  studentId: string,
  conversationId: string,
  input: { title: string; messages: AdmissionConversationTurn[] }
): Promise<void> {
  if (!studentId || !conversationId) {
    throw new Error("Student ID and conversation ID are required.");
  }
  const path = `students/${studentId}/admissionConversations/${conversationId}`;
  const sanitizedMessages = sanitizeConversationTurns(input.messages);
  const lastTurn = sanitizedMessages[sanitizedMessages.length - 1];
  const lastPreview = clampString(
    typeof lastTurn?.text === "string" ? lastTurn.text : input.title,
    320
  );

  try {
    await updateDoc(
      doc(db, "students", studentId, "admissionConversations", conversationId),
      {
        title: clampString(input.title, 160) || "Admission Guidance Chat",
        messages: sanitizedMessages,
        messageCount: sanitizedMessages.length,
        lastMessagePreview: lastPreview,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdmissionConversationRecord(
  studentId: string,
  conversationId: string
): Promise<void> {
  const path = `students/${studentId}/admissionConversations/${conversationId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "admissionConversations", conversationId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildAdmissionEligibilityCheckPayload(
  ownerId: string,
  studentId: string,
  input: AdmissionEligibilityInput,
  evaluation: AdmissionEligibilityEvaluation
) {
  const cleanObtained =
    typeof input.obtainedMarks === "number" && Number.isFinite(input.obtainedMarks)
      ? Math.min(10000, Math.max(0, input.obtainedMarks))
      : null;
  const cleanMax =
    typeof input.maxMarks === "number" && Number.isFinite(input.maxMarks) && input.maxMarks > 0
      ? Math.min(10000, input.maxMarks)
      : null;
  const cleanDirect =
    typeof input.directPercentage === "number" && Number.isFinite(input.directPercentage)
      ? Math.min(100, Math.max(0, input.directPercentage))
      : null;
  const cleanComputed =
    typeof evaluation.computedPercentage === "number" &&
    Number.isFinite(evaluation.computedPercentage)
      ? Math.min(100, Math.max(0, evaluation.computedPercentage))
      : null;

  return {
    ownerId,
    studentId,
    input: {
      qualificationLevel: clampString(input.qualificationLevel, 80),
      boardOrUniversity: clampString(input.boardOrUniversity, 160),
      relevantSubjects: (input.relevantSubjects ?? [])
        .slice(0, 20)
        .map((s) => clampString(s, 60))
        .filter(Boolean),
      obtainedMarks: cleanObtained,
      maxMarks: cleanMax,
      directPercentage: cleanDirect,
      targetCourseId: clampString(input.targetCourseId, 80),
      targetCourseTitle: clampString(input.targetCourseTitle, 160),
      preferredInstitution: clampString(input.preferredInstitution, 160),
      admissionCategory: clampString(input.admissionCategory, 80),
    },
    evaluation: {
      status: evaluation.status,
      computedPercentage: cleanComputed,
      percentageCalculationNote: clampString(evaluation.percentageCalculationNote, 300),
      criteriaConfigured: Boolean(evaluation.criteriaConfigured),
      criteriaNotice: clampString(evaluation.criteriaNotice, 400),
      satisfiedCriteria: (evaluation.satisfiedCriteria ?? [])
        .slice(0, 20)
        .map((s) => clampString(s, 240))
        .filter(Boolean),
      unmetCriteria: (evaluation.unmetCriteria ?? [])
        .slice(0, 20)
        .map((s) => clampString(s, 240))
        .filter(Boolean),
      unverifiedCriteria: (evaluation.unverifiedCriteria ?? [])
        .slice(0, 20)
        .map((s) => clampString(s, 240))
        .filter(Boolean),
      guidanceSummary: clampString(evaluation.guidanceSummary, 1000),
      disclaimer: clampString(evaluation.disclaimer, 500),
    },
  };
}

export async function listStudentAdmissionEligibilityChecks(
  ownerId: string,
  studentId: string
): Promise<StudentAdmissionEligibilityCheck[]> {
  const path = `students/${studentId}/admissionEligibilityChecks`;
  try {
    const q = query(
      collection(db, "students", studentId, "admissionEligibilityChecks"),
      where("ownerId", "==", ownerId),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentAdmissionEligibilityCheck, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAdmissionEligibilityCheckRecord(
  ownerId: string,
  studentId: string,
  input: AdmissionEligibilityInput,
  evaluation: AdmissionEligibilityEvaluation
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save an eligibility check.");
  }
  const path = `students/${studentId}/admissionEligibilityChecks`;
  const payload = buildAdmissionEligibilityCheckPayload(
    ownerId,
    studentId,
    input,
    evaluation
  );
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "admissionEligibilityChecks"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAdmissionEligibilityCheckRecord(
  studentId: string,
  checkId: string
): Promise<void> {
  const path = `students/${studentId}/admissionEligibilityChecks/${checkId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "admissionEligibilityChecks", checkId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildAdmissionChecklistPayload(
  ownerId: string,
  studentId: string,
  items: AdmissionDocumentChecklistItem[]
) {
  const sanitizedItems: AdmissionDocumentChecklistItem[] = items
    .slice(0, 25)
    .map((item, idx) => ({
      id: clampString(item.id, 60) || `doc-${idx + 1}`,
      title: clampString(item.title, 160) || `Document ${idx + 1}`,
      category:
        item.category === "Identity & Photos" ||
        item.category === "Certificates" ||
        item.category === "Entrance & Applications"
          ? item.category
          : "Academic",
      description: clampString(item.description, 400),
      applicabilityNote: clampString(item.applicabilityNote, 240),
      status: item.status === "prepared" ? "prepared" : "pending",
      updatedAtMs:
        typeof item.updatedAtMs === "number" && Number.isFinite(item.updatedAtMs)
          ? item.updatedAtMs
          : Date.now(),
    }));

  const totalCount = sanitizedItems.length;
  const preparedCount = sanitizedItems.filter((i) => i.status === "prepared").length;
  const completionPercentage =
    totalCount > 0 ? Math.round((preparedCount / totalCount) * 100) : 0;

  return {
    ownerId,
    studentId,
    items: sanitizedItems,
    preparedCount,
    totalCount,
    completionPercentage,
  };
}

export async function getStudentAdmissionChecklist(
  ownerId: string,
  studentId: string
): Promise<StudentAdmissionChecklist | null> {
  const path = `students/${studentId}/admissionChecklists`;
  try {
    const q = query(
      collection(db, "students", studentId, "admissionChecklists"),
      where("ownerId", "==", ownerId),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    return {
      id: docSnap.id,
      ...(docSnap.data() as Omit<StudentAdmissionChecklist, "id">),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudentAdmissionChecklist(
  ownerId: string,
  studentId: string,
  items: AdmissionDocumentChecklistItem[],
  existingChecklistId?: string | null
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save document checklist progress.");
  }
  const payload = buildAdmissionChecklistPayload(ownerId, studentId, items);
  if (payload.items.length === 0) {
    throw new Error("Checklist must contain at least one document item.");
  }

  if (existingChecklistId) {
    const path = `students/${studentId}/admissionChecklists/${existingChecklistId}`;
    try {
      await updateDoc(
        doc(db, "students", studentId, "admissionChecklists", existingChecklistId),
        {
          items: payload.items,
          preparedCount: payload.preparedCount,
          totalCount: payload.totalCount,
          completionPercentage: payload.completionPercentage,
          updatedAt: serverTimestamp(),
        }
      );
      return existingChecklistId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const path = `students/${studentId}/admissionChecklists`;
    try {
      const docRef = await addDoc(
        collection(db, "students", studentId, "admissionChecklists"),
        {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

// --- Module 7: AI Interview Preparation Assistant Subcollections ---

const VALID_INTERVIEW_CATEGORIES: InterviewCategory[] = [
  "Programming Fundamentals",
  "Data Structures & Algorithms",
  "Object-Oriented Programming",
  "Database Management Systems",
  "Operating Systems",
  "Computer Networks",
  "Web Development",
  "Java",
  "Python",
  "React",
  "Backend Development",
  "AI & Machine Learning",
  "Project-Based Questions",
  "Behavioral Questions",
  "HR Questions",
];

function sanitizeInterviewCategory(cat: unknown): InterviewCategory {
  return typeof cat === "string" && VALID_INTERVIEW_CATEGORIES.includes(cat as InterviewCategory)
    ? (cat as InterviewCategory)
    : "Programming Fundamentals";
}

function sanitizeInterviewDifficulty(diff: unknown): InterviewDifficulty {
  return diff === "Beginner" || diff === "Intermediate" || diff === "Advanced"
    ? diff
    : "Intermediate";
}

function sanitizeInterviewQuestions(
  questions: InterviewQuestionItem[],
  maxItems = 10
): InterviewQuestionItem[] {
  return questions.slice(0, maxItems).map((q, idx) => {
    const clean: InterviewQuestionItem = {
      id: clampString(q.id, 80) || `q-${idx + 1}`,
      question: clampString(q.question, 600) || `Interview question ${idx + 1}`,
      category: sanitizeInterviewCategory(q.category),
      difficulty: sanitizeInterviewDifficulty(q.difficulty),
      source:
        q.source === "ai_generated" || q.source === "resume_project"
          ? q.source
          : "curated_fallback",
      focusTopic: clampString(q.focusTopic, 80) || "Core Concept",
      groundingNote: clampString(q.groundingNote, 240) || "Grounded in student context.",
    };
    const projRef = clampString(q.projectReference, 120);
    if (projRef) {
      clean.projectReference = projRef;
    }
    return clean;
  });
}

function sanitizePracticeAttempts(
  attempts: PracticeQuestionAttempt[]
): PracticeQuestionAttempt[] {
  return attempts.slice(0, 10).map((a, idx) => {
    const clean: PracticeQuestionAttempt = {
      questionId: clampString(a.questionId, 80) || `q-${idx + 1}`,
      answerText: clampString(a.answerText, 5000),
      markedForReview: Boolean(a.markedForReview),
      savedAtMs:
        typeof a.savedAtMs === "number" && Number.isFinite(a.savedAtMs)
          ? a.savedAtMs
          : Date.now(),
    };
    const evalId = clampString(a.evaluationId, 128);
    if (evalId) {
      clean.evaluationId = evalId;
    }
    return clean;
  });
}

function sanitizeEvaluationPayload(
  evalPayload: InterviewAnswerEvaluationPayload
): InterviewAnswerEvaluationPayload {
  const clampScore = (val: unknown): number => {
    const n = typeof val === "number" ? val : Number(val);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0;
  };

  const dims = evalPayload.dimensionScores
    ? {
        technicalCorrectness: clampScore(evalPayload.dimensionScores.technicalCorrectness),
        conceptualUnderstanding: clampScore(evalPayload.dimensionScores.conceptualUnderstanding),
        clarity: clampScore(evalPayload.dimensionScores.clarity),
        completeness: clampScore(evalPayload.dimensionScores.completeness),
        practicalApplication: clampScore(evalPayload.dimensionScores.practicalApplication),
        communicationQuality: clampScore(evalPayload.dimensionScores.communicationQuality),
      }
    : null;

  const clean: InterviewAnswerEvaluationPayload = {
    evaluationMode:
      evalPayload.evaluationMode === "gemini" ||
      evalPayload.evaluationMode === "deterministic_rubric"
        ? evalPayload.evaluationMode
        : "pending_evaluation",
    modelUsed: clampString(evalPayload.modelUsed, 80) || "pending",
    overallScore:
      typeof evalPayload.overallScore === "number" &&
      Number.isFinite(evalPayload.overallScore)
        ? Math.min(100, Math.max(0, Math.round(evalPayload.overallScore)))
        : null,
    dimensionScores: dims,
    strengths: (evalPayload.strengths ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    missingConcepts: (evalPayload.missingConcepts ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    improvements: (evalPayload.improvements ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    suggestedStrongerAnswer: clampString(evalPayload.suggestedStrongerAnswer, 2000),
    followUpQuestion: clampString(evalPayload.followUpQuestion, 500),
    educationalNotice:
      clampString(evalPayload.educationalNotice, 600) ||
      "Educational coaching feedback only.",
  };

  const fbReason = clampString(evalPayload.fallbackReason, 300);
  if (fbReason) {
    clean.fallbackReason = fbReason;
  }
  return clean;
}

function sanitizeMockTurns(turns: MockInterviewTurn[]): MockInterviewTurn[] {
  return turns.slice(0, 20).map((t, idx) => {
    const clean: MockInterviewTurn = {
      id: clampString(t.id, 80) || `turn-${idx + 1}`,
      questionIndex:
        typeof t.questionIndex === "number" && Number.isFinite(t.questionIndex)
          ? Math.max(0, Math.min(19, Math.round(t.questionIndex)))
          : idx,
      questionId: clampString(t.questionId, 80) || `q-${idx + 1}`,
      questionText: clampString(t.questionText, 1000) || "Mock question",
      category: sanitizeInterviewCategory(t.category),
      difficulty: sanitizeInterviewDifficulty(t.difficulty),
      isFollowUp: Boolean(t.isFollowUp),
      studentAnswer: clampString(t.studentAnswer, 5000),
      answeredAtMs:
        typeof t.answeredAtMs === "number" && Number.isFinite(t.answeredAtMs)
          ? t.answeredAtMs
          : Date.now(),
    };
    const parentQId = clampString(t.followUpToQuestionId, 80);
    if (parentQId) {
      clean.followUpToQuestionId = parentQId;
    }
    return clean;
  });
}

function sanitizeMockReport(report: MockInterviewReport | null): MockInterviewReport | null {
  if (!report) return null;
  const clean: MockInterviewReport = {
    overallScore:
      typeof report.overallScore === "number" && Number.isFinite(report.overallScore)
        ? Math.min(100, Math.max(0, Math.round(report.overallScore)))
        : null,
    summary: clampString(report.summary, 1500) || "Mock interview completed.",
    strengths: (report.strengths ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    areasForImprovement: (report.areasForImprovement ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    conceptsToRevise: (report.conceptsToRevise ?? [])
      .slice(0, 8)
      .map((s) => clampString(s, 200))
      .filter(Boolean),
    communicationFeedback: (report.communicationFeedback ?? [])
      .slice(0, 6)
      .map((s) => clampString(s, 240))
      .filter(Boolean),
    recommendedNextCategory: sanitizeInterviewCategory(report.recommendedNextCategory),
    evaluationMode:
      report.evaluationMode === "gemini" || report.evaluationMode === "deterministic_rubric"
        ? report.evaluationMode
        : "pending_evaluation",
    modelUsed: clampString(report.modelUsed, 80) || "deterministic-rubric-fallback",
    educationalNotice:
      clampString(report.educationalNotice, 600) || "Educational coaching feedback only.",
  };
  const fbReason = clampString(report.fallbackReason, 300);
  if (fbReason) {
    clean.fallbackReason = fbReason;
  }
  return clean;
}

export function buildInterviewQuestionSetPayload(
  ownerId: string,
  studentId: string,
  input: {
    title: string;
    targetRole: string;
    category: InterviewCategory;
    difficulty: InterviewDifficulty;
    generationMode: InterviewGenerationMode;
    modelUsed: string;
    projectDescriptionUsed?: string;
    questions: InterviewQuestionItem[];
  }
) {
  const sanitizedQuestions = sanitizeInterviewQuestions(input.questions ?? [], 10);
  if (sanitizedQuestions.length === 0) {
    throw new Error("A question set must contain at least one question.");
  }

  return {
    ownerId,
    studentId,
    title: clampString(input.title, 180) || "Interview Practice Set",
    targetRole: clampString(input.targetRole, 140) || "Software Engineer",
    category: sanitizeInterviewCategory(input.category),
    difficulty: sanitizeInterviewDifficulty(input.difficulty),
    generationMode:
      input.generationMode === "gemini" ? ("gemini" as const) : ("curated_fallback" as const),
    modelUsed: clampString(input.modelUsed, 80) || "curated-question-bank",
    projectDescriptionUsed: clampString(input.projectDescriptionUsed, 1200),
    questions: sanitizedQuestions,
  };
}

export async function listStudentInterviewQuestionSets(
  ownerId: string,
  studentId: string
): Promise<StudentInterviewQuestionSet[]> {
  const path = `students/${studentId}/interviewQuestionSets`;
  try {
    const q = query(
      collection(db, "students", studentId, "interviewQuestionSets"),
      where("ownerId", "==", ownerId),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentInterviewQuestionSet, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInterviewQuestionSetRecord(
  ownerId: string,
  studentId: string,
  input: Parameters<typeof buildInterviewQuestionSetPayload>[2]
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save an interview question set.");
  }
  const path = `students/${studentId}/interviewQuestionSets`;
  const payload = buildInterviewQuestionSetPayload(ownerId, studentId, input);
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "interviewQuestionSets"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteInterviewQuestionSetRecord(
  studentId: string,
  questionSetId: string
): Promise<void> {
  const path = `students/${studentId}/interviewQuestionSets/${questionSetId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "interviewQuestionSets", questionSetId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildInterviewPracticeSessionPayload(
  ownerId: string,
  studentId: string,
  input: {
    questionSetId: string;
    title: string;
    targetRole: string;
    category: InterviewCategory;
    difficulty: InterviewDifficulty;
    status: "in_progress" | "completed";
    timerMinutes: number | null;
    questions: InterviewQuestionItem[];
    attempts: PracticeQuestionAttempt[];
    evaluatedCount: number;
    averageScore: number | null;
    startedAtMs: number;
    completedAtMs: number | null;
  }
) {
  const sanitizedQuestions = sanitizeInterviewQuestions(input.questions ?? [], 10);
  if (sanitizedQuestions.length === 0) {
    throw new Error("Practice session must contain at least one question.");
  }
  const sanitizedAttempts = sanitizePracticeAttempts(input.attempts ?? []);
  const answeredCount = sanitizedAttempts.filter((a) => a.answerText.trim().length > 0).length;

  return {
    ownerId,
    studentId,
    questionSetId: clampString(input.questionSetId, 128) || "ad-hoc-set",
    title: clampString(input.title, 180) || "Interview Practice Session",
    targetRole: clampString(input.targetRole, 140) || "Software Engineer",
    category: sanitizeInterviewCategory(input.category),
    difficulty: sanitizeInterviewDifficulty(input.difficulty),
    status: input.status === "completed" ? ("completed" as const) : ("in_progress" as const),
    timerMinutes:
      typeof input.timerMinutes === "number" &&
      Number.isFinite(input.timerMinutes) &&
      input.timerMinutes >= 1
        ? Math.min(120, Math.round(input.timerMinutes))
        : null,
    questions: sanitizedQuestions,
    attempts: sanitizedAttempts,
    answeredCount: Math.min(10, Math.max(0, answeredCount)),
    totalQuestions: sanitizedQuestions.length,
    evaluatedCount: Math.min(10, Math.max(0, Math.round(Number(input.evaluatedCount) || 0))),
    averageScore:
      typeof input.averageScore === "number" && Number.isFinite(input.averageScore)
        ? Math.min(100, Math.max(0, Math.round(input.averageScore)))
        : null,
    startedAtMs:
      typeof input.startedAtMs === "number" && Number.isFinite(input.startedAtMs)
        ? input.startedAtMs
        : Date.now(),
    completedAtMs:
      typeof input.completedAtMs === "number" && Number.isFinite(input.completedAtMs)
        ? input.completedAtMs
        : null,
  };
}

export async function listStudentInterviewPracticeSessions(
  ownerId: string,
  studentId: string
): Promise<StudentInterviewPracticeSession[]> {
  const path = `students/${studentId}/interviewPracticeSessions`;
  try {
    const q = query(
      collection(db, "students", studentId, "interviewPracticeSessions"),
      where("ownerId", "==", ownerId),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentInterviewPracticeSession, "id">),
      }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInterviewPracticeSessionRecord(
  ownerId: string,
  studentId: string,
  input: Parameters<typeof buildInterviewPracticeSessionPayload>[2]
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save a practice session.");
  }
  const path = `students/${studentId}/interviewPracticeSessions`;
  const payload = buildInterviewPracticeSessionPayload(ownerId, studentId, input);
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "interviewPracticeSessions"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInterviewPracticeSessionRecord(
  studentId: string,
  sessionId: string,
  input: {
    attempts: PracticeQuestionAttempt[];
    evaluatedCount: number;
    averageScore: number | null;
    status: "in_progress" | "completed";
    completedAtMs: number | null;
  }
): Promise<void> {
  if (!studentId || !sessionId) {
    throw new Error("Student ID and practice session ID are required.");
  }
  const path = `students/${studentId}/interviewPracticeSessions/${sessionId}`;
  const sanitizedAttempts = sanitizePracticeAttempts(input.attempts ?? []);
  const answeredCount = sanitizedAttempts.filter((a) => a.answerText.trim().length > 0).length;

  try {
    await updateDoc(
      doc(db, "students", studentId, "interviewPracticeSessions", sessionId),
      {
        attempts: sanitizedAttempts,
        answeredCount: Math.min(10, Math.max(0, answeredCount)),
        evaluatedCount: Math.min(10, Math.max(0, Math.round(Number(input.evaluatedCount) || 0))),
        averageScore:
          typeof input.averageScore === "number" && Number.isFinite(input.averageScore)
            ? Math.min(100, Math.max(0, Math.round(input.averageScore)))
            : null,
        status: input.status === "completed" ? "completed" : "in_progress",
        completedAtMs:
          typeof input.completedAtMs === "number" && Number.isFinite(input.completedAtMs)
            ? input.completedAtMs
            : null,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInterviewPracticeSessionRecord(
  studentId: string,
  sessionId: string
): Promise<void> {
  const path = `students/${studentId}/interviewPracticeSessions/${sessionId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "interviewPracticeSessions", sessionId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildInterviewEvaluationPayload(
  ownerId: string,
  studentId: string,
  input: {
    sessionId: string;
    sessionType: "practice" | "mock";
    questionId: string;
    questionText: string;
    category: InterviewCategory;
    difficulty: InterviewDifficulty;
    studentAnswer: string;
    evaluation: InterviewAnswerEvaluationPayload;
  }
) {
  const cleanAnswer = clampString(input.studentAnswer, 5000);
  if (!cleanAnswer) {
    throw new Error("Student answer cannot be empty when saving evaluation.");
  }

  return {
    ownerId,
    studentId,
    sessionId: clampString(input.sessionId, 128) || "practice-session",
    sessionType: input.sessionType === "mock" ? ("mock" as const) : ("practice" as const),
    questionId: clampString(input.questionId, 80) || "question-1",
    questionText: clampString(input.questionText, 1000) || "Interview question",
    category: sanitizeInterviewCategory(input.category),
    difficulty: sanitizeInterviewDifficulty(input.difficulty),
    studentAnswer: cleanAnswer,
    evaluation: sanitizeEvaluationPayload(input.evaluation),
  };
}

export async function listStudentInterviewEvaluations(
  ownerId: string,
  studentId: string
): Promise<StudentInterviewEvaluation[]> {
  const path = `students/${studentId}/interviewEvaluations`;
  try {
    const q = query(
      collection(db, "students", studentId, "interviewEvaluations"),
      where("ownerId", "==", ownerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentInterviewEvaluation, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createInterviewEvaluationRecord(
  ownerId: string,
  studentId: string,
  input: Parameters<typeof buildInterviewEvaluationPayload>[2]
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save an answer evaluation.");
  }
  const path = `students/${studentId}/interviewEvaluations`;
  const payload = buildInterviewEvaluationPayload(ownerId, studentId, input);
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "interviewEvaluations"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteInterviewEvaluationRecord(
  studentId: string,
  evaluationId: string
): Promise<void> {
  const path = `students/${studentId}/interviewEvaluations/${evaluationId}`;
  try {
    await deleteDoc(
      doc(db, "students", studentId, "interviewEvaluations", evaluationId)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildMockInterviewPayload(
  ownerId: string,
  studentId: string,
  input: {
    title: string;
    targetRole: string;
    difficulty: InterviewDifficulty;
    interviewType: MockInterviewType;
    questionCount: number;
    status: "in_progress" | "completed" | "exited";
    questions: InterviewQuestionItem[];
    turns: MockInterviewTurn[];
    currentQuestionIndex: number;
    generationMode: InterviewGenerationMode;
    modelUsed: string;
    report: MockInterviewReport | null;
    startedAtMs: number;
    completedAtMs: number | null;
  }
) {
  const sanitizedQuestions = sanitizeInterviewQuestions(input.questions ?? [], 8);
  if (sanitizedQuestions.length === 0) {
    throw new Error("A mock interview must include at least one question.");
  }

  const interviewType: MockInterviewType =
    input.interviewType === "HR" ||
    input.interviewType === "Behavioral" ||
    input.interviewType === "Mixed"
      ? input.interviewType
      : "Technical";

  return {
    ownerId,
    studentId,
    title: clampString(input.title, 180) || `${interviewType} Mock Interview`,
    targetRole: clampString(input.targetRole, 140) || "Software Engineer",
    difficulty: sanitizeInterviewDifficulty(input.difficulty),
    interviewType,
    questionCount: Math.min(8, Math.max(2, Math.round(Number(input.questionCount) || 4))),
    status:
      input.status === "completed"
        ? ("completed" as const)
        : input.status === "exited"
          ? ("exited" as const)
          : ("in_progress" as const),
    questions: sanitizedQuestions,
    turns: sanitizeMockTurns(input.turns ?? []),
    currentQuestionIndex: Math.min(
      10,
      Math.max(0, Math.round(Number(input.currentQuestionIndex) || 0))
    ),
    generationMode:
      input.generationMode === "gemini" ? ("gemini" as const) : ("curated_fallback" as const),
    modelUsed: clampString(input.modelUsed, 80) || "curated-question-bank",
    report: sanitizeMockReport(input.report ?? null),
    startedAtMs:
      typeof input.startedAtMs === "number" && Number.isFinite(input.startedAtMs)
        ? input.startedAtMs
        : Date.now(),
    completedAtMs:
      typeof input.completedAtMs === "number" && Number.isFinite(input.completedAtMs)
        ? input.completedAtMs
        : null,
  };
}

export async function listStudentMockInterviews(
  ownerId: string,
  studentId: string
): Promise<StudentMockInterview[]> {
  const path = `students/${studentId}/mockInterviews`;
  try {
    const q = query(
      collection(db, "students", studentId, "mockInterviews"),
      where("ownerId", "==", ownerId),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentMockInterview, "id">),
      }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMockInterviewRecord(
  ownerId: string,
  studentId: string,
  input: Parameters<typeof buildMockInterviewPayload>[2]
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected to save a mock interview.");
  }
  const path = `students/${studentId}/mockInterviews`;
  const payload = buildMockInterviewPayload(ownerId, studentId, input);
  try {
    const docRef = await addDoc(
      collection(db, "students", studentId, "mockInterviews"),
      {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMockInterviewRecord(
  studentId: string,
  mockId: string,
  input: {
    turns: MockInterviewTurn[];
    currentQuestionIndex: number;
    status: "in_progress" | "completed" | "exited";
    report: MockInterviewReport | null;
    completedAtMs: number | null;
  }
): Promise<void> {
  if (!studentId || !mockId) {
    throw new Error("Student ID and mock interview ID are required.");
  }
  const path = `students/${studentId}/mockInterviews/${mockId}`;
  try {
    await updateDoc(doc(db, "students", studentId, "mockInterviews", mockId), {
      turns: sanitizeMockTurns(input.turns ?? []),
      currentQuestionIndex: Math.min(
        10,
        Math.max(0, Math.round(Number(input.currentQuestionIndex) || 0))
      ),
      status:
        input.status === "completed"
          ? "completed"
          : input.status === "exited"
            ? "exited"
            : "in_progress",
      report: sanitizeMockReport(input.report ?? null),
      completedAtMs:
        typeof input.completedAtMs === "number" && Number.isFinite(input.completedAtMs)
          ? input.completedAtMs
          : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMockInterviewRecord(
  studentId: string,
  mockId: string
): Promise<void> {
  const path = `students/${studentId}/mockInterviews/${mockId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "mockInterviews", mockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listStudentSkillAssessments(
  ownerId: string,
  studentId: string
): Promise<SkillAssessmentRecord[]> {
  const path = `students/${studentId}/skillAssessments`;
  try {
    const q = query(
      collection(db, "students", studentId, "skillAssessments"),
      where("ownerId", "==", ownerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<SkillAssessmentRecord, "id">),
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateSkillAssessmentInput {
  skillName: string;
  category: string;
  status: SkillProofStatus;
  score?: number | null;
  evidenceText?: string;
  verificationNotes?: string;
}

export async function createSkillAssessmentRecord(
  ownerId: string,
  studentId: string,
  input: CreateSkillAssessmentInput
): Promise<string> {
  if (!studentId) {
    throw new Error("A student profile must be selected.");
  }
  const skillName = clampString(input.skillName, 120);
  if (!skillName) {
    throw new Error("Skill name is required.");
  }
  const category = clampString(input.category, 80) || "Technical Skill";
  const evidenceText = clampString(input.evidenceText, 2000);
  const verificationNotes = clampString(input.verificationNotes, 1000);
  const score =
    typeof input.score === "number" && Number.isFinite(input.score)
      ? Math.min(100, Math.max(0, input.score))
      : null;
  const verifiedDateMs = input.status === "verified" ? Date.now() : null;

  const path = `students/${studentId}/skillAssessments`;
  try {
    const docRef = await addDoc(collection(db, "students", studentId, "skillAssessments"), {
      ownerId,
      studentId,
      skillName,
      category,
      status: input.status,
      score,
      evidenceText,
      verificationNotes,
      verifiedDateMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSkillAssessmentRecord(
  studentId: string,
  assessmentId: string,
  input: {
    status: SkillProofStatus;
    score?: number | null;
    evidenceText?: string;
    verificationNotes?: string;
  }
): Promise<void> {
  if (!studentId || !assessmentId) {
    throw new Error("Student ID and assessment ID are required.");
  }
  const evidenceText = clampString(input.evidenceText, 2000);
  const verificationNotes = clampString(input.verificationNotes, 1000);
  const score =
    typeof input.score === "number" && Number.isFinite(input.score)
      ? Math.min(100, Math.max(0, input.score))
      : null;
  const verifiedDateMs = input.status === "verified" ? Date.now() : null;

  const path = `students/${studentId}/skillAssessments/${assessmentId}`;
  try {
    await updateDoc(doc(db, "students", studentId, "skillAssessments", assessmentId), {
      status: input.status,
      score,
      evidenceText,
      verificationNotes,
      verifiedDateMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSkillAssessmentRecord(
  studentId: string,
  assessmentId: string
): Promise<void> {
  const path = `students/${studentId}/skillAssessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "skillAssessments", assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}




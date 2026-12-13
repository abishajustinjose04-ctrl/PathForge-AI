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
  CareerAiExplanationPayload,
  CareerComponentAvailability,
  CareerComponentWeights,
  CareerRecommendationItem,
  CareerSourceSummary,
  CreateStudentInput,
  LearningPreferences,
  ResumeAnalysisPayload,
  RoadmapMilestone,
  RoadmapPortfolioCapstone,
  RoadmapProgressSummary,
  RoadmapSkillGapSummary,
  RoadmapStage,
  StudentAssessment,
  StudentAssessmentInput,
  StudentCareerRecommendation,
  StudentLearningRoadmap,
  StudentResumeAnalysis,
  UpdateStudentInput,
  UserProfile,
} from "../types/domain";
import { OperationType } from "../types/firebase";
import { db, handleFirestoreError } from "./firebase";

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

export async function createLearningRoadmapRecord(
  ownerId: string,
  studentId: string,
  input: CreateLearningRoadmapInput
): Promise<string> {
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

  const path = `students/${studentId}/learningRoadmaps`;
  try {
    const docRef = await addDoc(collection(db, "students", studentId, "learningRoadmaps"), {
      ownerId,
      studentId,
      careerId: clampString(input.careerId, 80) || "custom-career",
      careerTitle: clampString(input.careerTitle, 120) || "Career Path",
      title: clampString(input.title, 180) || "Personalized Learning Roadmap",
      generationMode: input.generationMode === "gemini" ? "gemini" : "deterministic",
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


import type { Timestamp } from "firebase/firestore";

export type WorkspaceMode = "counselor" | "educator" | "student";

export type AcademicLevel =
  | "High School"
  | "Undergraduate"
  | "Graduate"
  | "Bootcamp"
  | "Other";

export type StudentStatus = "active" | "onboarding" | "archived";

export type AiModuleKey =
  | "performance"
  | "resume"
  | "career"
  | "roadmap"
  | "admission"
  | "interview";

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  workspaceMode: WorkspaceMode;
  institution?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StudentProfile {
  id: string;
  ownerId: string;
  fullName: string;
  email?: string;
  academicLevel: AcademicLevel;
  majorOrTrack?: string;
  targetGoal?: string;
  status: StudentStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CreateStudentInput {
  fullName: string;
  email?: string;
  academicLevel: AcademicLevel;
  majorOrTrack?: string;
  targetGoal?: string;
  status?: "active" | "onboarding";
}

export interface UpdateStudentInput {
  fullName: string;
  email?: string;
  academicLevel: AcademicLevel;
  majorOrTrack?: string;
  targetGoal?: string;
  status: "active" | "onboarding";
}

export type RiskLevel = "Low Risk" | "Moderate Risk" | "High Risk";

export interface RiskThresholds {
  lowRiskMin: number;
  moderateRiskMin: number;
}

export interface StudentAssessment {
  id: string;
  ownerId: string;
  studentId: string;
  assessmentDate: string;
  attendancePercentage: number;
  internalMarks: number;
  internalMaxMarks: number;
  assignmentMarks: number;
  assignmentMaxMarks: number;
  studyHoursPerWeek: number;
  previousExamMarks: number;
  previousExamMaxMarks: number;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StudentAssessmentInput {
  assessmentDate: string;
  attendancePercentage: number;
  internalMarks: number;
  internalMaxMarks: number;
  assignmentMarks: number;
  assignmentMaxMarks: number;
  studyHoursPerWeek: number;
  previousExamMarks: number;
  previousExamMaxMarks: number;
  notes?: string;
}

export interface AiSession {
  id: string;
  ownerId: string;
  studentId: string;
  module: AiModuleKey;
  title: string;
  status: "draft" | "completed" | "archived";
  summary?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ServerHealthStatus {
  status: "ok" | "error";
  service: string;
  aiConfigured: boolean;
  model: string;
  timestamp: string;
}

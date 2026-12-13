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
  careerInterests?: string[];
  learningPreferences?: LearningPreferences;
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

export interface ResumeProfileInfo {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
}

export interface ResumeEducationItem {
  institution: string;
  degree: string;
  field: string;
  period: string;
  details: string;
}

export interface ResumeTechnicalSkill {
  name: string;
  category: string;
  evidence: string;
}

export interface ResumeSoftSkill {
  name: string;
  evidence: string;
}

export interface ResumeSkillCategorySummary {
  category: string;
  count: number;
  skills: string[];
}

export interface ResumeProjectItem {
  name: string;
  summary: string;
  technologies: string[];
  improvedBullet: string;
  improvementRationale: string;
}

export interface ResumeWorkItem {
  role: string;
  organization: string;
  period: string;
  highlights: string[];
}

export interface ResumeStrengthItem {
  title: string;
  detail: string;
  evidence: string;
}

export interface ResumeSkillGapItem {
  skill: string;
  reason: string;
}

export interface ResumeRecommendationItem {
  area: string;
  suggestion: string;
  priority: "High" | "Medium" | "Low";
}

export interface ResumeFormattingIssueItem {
  issue: string;
  fix: string;
}

export interface ResumeAnalysisPayload {
  overallSummary: string;
  profile: ResumeProfileInfo;
  education: ResumeEducationItem[];
  technicalSkills: ResumeTechnicalSkill[];
  softSkills: ResumeSoftSkill[];
  flatSkills: string[];
  skillCategories: ResumeSkillCategorySummary[];
  projects: ResumeProjectItem[];
  workExperience: ResumeWorkItem[];
  certifications: string[];
  achievements: string[];
  strengths: ResumeStrengthItem[];
  missingOrUnderrepresentedSkills: ResumeSkillGapItem[];
  recommendations: ResumeRecommendationItem[];
  formattingAndContentIssues: ResumeFormattingIssueItem[];
  missingInformation: string[];
}

export interface ResumeAnalyzeResponse {
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  extractedCharCount: number;
  extractedTextPreview: string;
  model: string;
  analysis: ResumeAnalysisPayload;
}

export interface StudentResumeAnalysis extends ResumeAnalysisPayload {
  id: string;
  ownerId: string;
  studentId: string;
  fileName: string;
  fileType: "pdf" | "docx";
  fileSizeBytes: number;
  extractedCharCount: number;
  targetRole?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type CareerMatchLevel = "Strong Match" | "Moderate Match" | "Emerging Match";

export interface CareerProfile {
  id: string;
  title: string;
  shortDescription: string;
  requiredTechnicalSkills: string[];
  importantOptionalSkills: string[];
  relevantSoftSkills: string[];
  relatedInterests: string[];
  relevantAcademicTracks: string[];
  beginnerLearningPriorities: string[];
  typicalResponsibilities: string[];
  suggestedNextSteps: string[];
}

export interface CareerComponentWeights {
  technical: number;
  academic: number;
  soft: number;
  interest: number;
}

export interface CareerComponentAvailability {
  technical: boolean;
  academic: boolean;
  soft: boolean;
  interest: boolean;
}

export interface CareerComponentScores {
  technical: number | null;
  academic: number | null;
  soft: number | null;
  interest: number | null;
}

export interface CareerRecommendationItem {
  careerId: string;
  title: string;
  description: string;
  compatibilityScore: number;
  matchLevel: CareerMatchLevel;
  componentScores: CareerComponentScores;
  matchedRequiredSkills: string[];
  matchedOptionalSkills: string[];
  missingSkills: string[];
  matchedSoftSkills: string[];
  missingSoftSkills: string[];
  academicAlignmentSummary: string;
  softSkillAlignmentSummary: string;
  interestAlignmentSummary: string;
  whyRecommended: string;
  improvementSteps: string[];
}

export interface CareerTopMatchAiDetail {
  careerTitle: string;
  rationale: string;
  keyStrengths: string[];
  priorityGaps: string[];
  realisticNextStep: string;
}

export interface CareerAiExplanationPayload {
  executiveSummary: string;
  topMatchAnalysis: CareerTopMatchAiDetail[];
  pathComparison: string;
  cautionNote: string;
  model: string;
}

export interface CareerSourceSummary {
  hasResume: boolean;
  resumeAnalysisId: string;
  resumeFileName: string;
  technicalSkillCount: number;
  softSkillCount: number;
  hasAssessment: boolean;
  assessmentId: string;
  assessmentDate: string;
  academicApi: number | null;
  hasAcademicProfile: boolean;
  academicTrackSummary: string;
  hasInterests: boolean;
}

export interface StudentCareerRecommendation {
  id: string;
  ownerId: string;
  studentId: string;
  sourceSummary: CareerSourceSummary;
  studentInterests: string[];
  activeWeights: CareerComponentWeights;
  availableComponents: CareerComponentAvailability;
  methodologyNote: string;
  topCareerId: string;
  recommendations: CareerRecommendationItem[];
  aiExplanation?: CareerAiExplanationPayload;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type LearningLevel = "Beginner" | "Intermediate" | "Advanced";

export type LearningFormatPreference =
  | "documentation"
  | "video"
  | "hands_on"
  | "mixed";

export interface LearningPreferences {
  learningLevel: LearningLevel;
  weeklyHours: number;
  targetWeeks: number;
  learningPreference: LearningFormatPreference;
  preferredCareerId?: string;
}

export type LearningResourceType =
  | "Documentation"
  | "Interactive Course"
  | "Tutorial"
  | "Hands-on Guide"
  | "Learning Path"
  | "Reference Book";

export interface VerifiedLearningResource {
  id: string;
  title: string;
  provider: string;
  skillTags: string[];
  primarySkill: string;
  resourceType: LearningResourceType;
  difficultyLevel: LearningLevel;
  url: string;
  verifiedDomain: string;
  rationale: string;
}

export type RoadmapMilestoneStatus = "not_started" | "in_progress" | "completed";

export interface RoadmapMilestone {
  id: string;
  stageId: string;
  weekLabel: string;
  title: string;
  objective: string;
  skillsCovered: string[];
  practicalExercises: string[];
  miniProject: string;
  completionCriteria: string;
  prerequisites: string[];
  estimatedHours: number;
  resourceIds: string[];
  status: RoadmapMilestoneStatus;
  notes: string;
  completedAtMs: number | null;
}

export interface RoadmapStage {
  id: string;
  stageNumber: number;
  title: string;
  focusSummary: string;
  skillsCovered: string[];
  estimatedWeeks: number;
  completionCriteria: string;
}

export interface RoadmapPortfolioCapstone {
  title: string;
  description: string;
  deliverables: string[];
  evaluationCriteria: string[];
  skillsApplied: string[];
}

export interface RoadmapSkillGapSummary {
  existingTechnicalSkills: string[];
  existingSoftSkills: string[];
  missingRequiredSkills: string[];
  missingOptionalSkills: string[];
  compatibilityScore: number | null;
  dataSourcesSummary: string;
}

export interface RoadmapProgressSummary {
  totalMilestones: number;
  completedMilestones: number;
  inProgressMilestones: number;
  remainingMilestones: number;
  completionPercentage: number;
  completedSkills: string[];
  remainingHours: number;
  remainingWeeks: number;
}

export interface StudentLearningRoadmap {
  id: string;
  ownerId: string;
  studentId: string;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AdmissionTaskStatus = "pending" | "completed";

export interface AdmissionChecklistTask {
  id: string;
  label: string;
  category: "Documents" | "Exams & Scores" | "Applications" | "Follow-Up";
  isGeneralGuidance: boolean;
  status: AdmissionTaskStatus;
}

export interface AdmissionChecklistProgress {
  totalTasks: number;
  completedTasks: number;
  completionPercentage: number;
}

export interface AdmissionChatMessage {
  id: string;
  role: "student" | "assistant";
  question?: string;
  answer?: AdmissionChatAnswerPayload;
  askedAtMs: number;
}

export interface AdmissionChatAnswerPayload {
  answerSummary: string;
  keyPoints: string[];
  verifiedInformation: string[];
  generalGuidance: string[];
  actionSteps: string[];
  uncertaintyNote: string;
  model: string;
}

export interface AdmissionProfileData {
  preferredCourse: string;
  qualification: string;
  academicMarks: string;
  locationPreferences: string;
  admissionInterests: string[];
}

export interface StudentAiSession {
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

export interface AdmissionSessionData {
  chatMessages: AdmissionChatMessage[];
  admissionProfile: AdmissionProfileData | null;
  checklistTasks: AdmissionChecklistTask[];
}

export interface StudentAdmissionSession extends StudentAiSession {
  chatMessages: AdmissionChatMessage[];
  admissionProfile: AdmissionProfileData | null;
  checklistTasks: AdmissionChecklistTask[];
}


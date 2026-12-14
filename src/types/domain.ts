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
  generationMode?: "gemini" | "deterministic_fallback";
  matchedFaqIds?: string[];
  followUpSuggestions?: string[];
  fallbackReason?: string;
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

export type AdmissionQualificationLevel =
  | "High School / Class 12"
  | "Diploma / Polytechnic"
  | "Undergraduate Degree"
  | "Graduate / Master's"
  | "Bootcamp / Equivalent";

export type AdmissionEligibilityStatus =
  | "eligible"
  | "potentially_eligible"
  | "insufficient_information"
  | "criteria_unavailable";

export interface AdmissionCriterionRule {
  id: string;
  courseId: string;
  courseTitle: string;
  institutionName: string;
  qualificationRequired: AdmissionQualificationLevel;
  minimumPercentage: number | null;
  requiredSubjects: string[];
  notes: string;
  isVerifiedOfficialRule: boolean;
}

export interface AdmissionEligibilityInput {
  qualificationLevel: AdmissionQualificationLevel | "";
  boardOrUniversity: string;
  relevantSubjects: string[];
  obtainedMarks: number | null;
  maxMarks: number | null;
  directPercentage: number | null;
  targetCourseId: string;
  targetCourseTitle: string;
  preferredInstitution: string;
  admissionCategory: string;
}

export interface AdmissionEligibilityEvaluation {
  status: AdmissionEligibilityStatus;
  computedPercentage: number | null;
  percentageCalculationNote: string;
  criteriaConfigured: boolean;
  criteriaNotice: string;
  satisfiedCriteria: string[];
  unmetCriteria: string[];
  unverifiedCriteria: string[];
  guidanceSummary: string;
  disclaimer: string;
}

export interface StudentAdmissionEligibilityCheck {
  id: string;
  ownerId: string;
  studentId: string;
  input: AdmissionEligibilityInput;
  evaluation: AdmissionEligibilityEvaluation;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AdmissionSampleCourse {
  id: string;
  title: string;
  qualificationLevel: "Undergraduate" | "Graduate" | "Diploma / Certificate";
  stream: string;
  subjectRequirements: string[];
  overview: string;
  careerPathways: string[];
  typicalSkillsRequired: string[];
  relatedStreams: string[];
  isSampleCatalogue: true;
}

export type AdmissionDocumentCategory =
  | "Academic"
  | "Identity & Photos"
  | "Certificates"
  | "Entrance & Applications";

export type AdmissionDocumentStatus = "prepared" | "pending";

export interface AdmissionDocumentChecklistItem {
  id: string;
  title: string;
  category: AdmissionDocumentCategory;
  description: string;
  applicabilityNote: string;
  status: AdmissionDocumentStatus;
  updatedAtMs: number;
}

export interface StudentAdmissionChecklist {
  id: string;
  ownerId: string;
  studentId: string;
  items: AdmissionDocumentChecklistItem[];
  preparedCount: number;
  totalCount: number;
  completionPercentage: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AdmissionFaqCategory =
  | "Application Process"
  | "Eligibility"
  | "Documents"
  | "Entrance Examinations"
  | "Course Selection"
  | "Scholarships"
  | "Admission Deadlines";

export interface AdmissionFaqItem {
  id: string;
  category: AdmissionFaqCategory;
  question: string;
  verifiedAnswer: string;
  verificationScope: string;
  officialVerificationReminder: string;
  keywords: string[];
}

export interface AdmissionConversationTurn {
  id: string;
  role: "student" | "assistant";
  text: string;
  answer?: AdmissionChatAnswerPayload;
  timestampMs: number;
}

export interface StudentAdmissionConversation {
  id: string;
  ownerId: string;
  studentId: string;
  title: string;
  messages: AdmissionConversationTurn[];
  messageCount: number;
  lastMessagePreview: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// --- Module 7: AI Interview Preparation Assistant ---

export type InterviewCategory =
  | "Programming Fundamentals"
  | "Data Structures & Algorithms"
  | "Object-Oriented Programming"
  | "Database Management Systems"
  | "Operating Systems"
  | "Computer Networks"
  | "Web Development"
  | "Java"
  | "Python"
  | "React"
  | "Backend Development"
  | "AI & Machine Learning"
  | "Project-Based Questions"
  | "Behavioral Questions"
  | "HR Questions";

export type InterviewDifficulty = "Beginner" | "Intermediate" | "Advanced";

export type MockInterviewType = "Technical" | "HR" | "Behavioral" | "Mixed";

export type InterviewGenerationMode = "gemini" | "curated_fallback";

export type InterviewEvaluationMode =
  | "gemini"
  | "deterministic_rubric"
  | "pending_evaluation";

export interface InterviewQuestionItem {
  id: string;
  question: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  source: "ai_generated" | "curated_fallback" | "resume_project";
  focusTopic: string;
  groundingNote: string;
  projectReference?: string;
}

export interface StudentInterviewQuestionSet {
  id: string;
  ownerId: string;
  studentId: string;
  title: string;
  targetRole: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  generationMode: InterviewGenerationMode;
  modelUsed: string;
  projectDescriptionUsed: string;
  questions: InterviewQuestionItem[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface InterviewDimensionScores {
  technicalCorrectness: number;
  conceptualUnderstanding: number;
  clarity: number;
  completeness: number;
  practicalApplication: number;
  communicationQuality: number;
}

export interface InterviewAnswerEvaluationPayload {
  evaluationMode: InterviewEvaluationMode;
  modelUsed: string;
  overallScore: number | null;
  dimensionScores: InterviewDimensionScores | null;
  strengths: string[];
  missingConcepts: string[];
  improvements: string[];
  suggestedStrongerAnswer: string;
  followUpQuestion: string;
  educationalNotice: string;
  fallbackReason?: string;
}

export interface StudentInterviewEvaluation {
  id: string;
  ownerId: string;
  studentId: string;
  sessionId: string;
  sessionType: "practice" | "mock";
  questionId: string;
  questionText: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  studentAnswer: string;
  evaluation: InterviewAnswerEvaluationPayload;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PracticeQuestionAttempt {
  questionId: string;
  answerText: string;
  markedForReview: boolean;
  savedAtMs: number;
  evaluationId?: string;
}

export interface StudentInterviewPracticeSession {
  id: string;
  ownerId: string;
  studentId: string;
  questionSetId: string;
  title: string;
  targetRole: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  status: "in_progress" | "completed";
  timerMinutes: number | null;
  questions: InterviewQuestionItem[];
  attempts: PracticeQuestionAttempt[];
  answeredCount: number;
  totalQuestions: number;
  evaluatedCount: number;
  averageScore: number | null;
  startedAtMs: number;
  completedAtMs: number | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MockInterviewTurn {
  id: string;
  questionIndex: number;
  questionId: string;
  questionText: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  isFollowUp: boolean;
  followUpToQuestionId?: string;
  studentAnswer: string;
  answeredAtMs: number;
}

export interface MockInterviewReport {
  overallScore: number | null;
  summary: string;
  strengths: string[];
  areasForImprovement: string[];
  conceptsToRevise: string[];
  communicationFeedback: string[];
  recommendedNextCategory: InterviewCategory;
  evaluationMode: InterviewEvaluationMode;
  modelUsed: string;
  educationalNotice: string;
  fallbackReason?: string;
}

export interface StudentMockInterview {
  id: string;
  ownerId: string;
  studentId: string;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SkillProofStatus =
  | "claimed"
  | "pending_review"
  | "verified"
  | "certificate_reviewed"
  | "retake_required";

export interface SkillAssessmentRecord {
  id: string;
  ownerId: string;
  studentId: string;
  skillName: string;
  category: string;
  status: SkillProofStatus;
  score: number | null;
  evidenceText: string;
  verificationNotes: string;
  verifiedDateMs: number | null;
  githubRepoUrl?: string;
  certificateUrl?: string;
  attemptHistory?: Array<{ score: number; dateMs: number }>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}




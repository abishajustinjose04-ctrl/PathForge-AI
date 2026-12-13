import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FolderGit2,
  LayoutDashboard,
  MessageSquareCode,
  Play,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { InterviewAnalyticsPanel } from "../components/interview/InterviewAnalyticsPanel";
import { MockInterviewPanel } from "../components/interview/MockInterviewPanel";
import { QuestionPracticePanel } from "../components/interview/QuestionPracticePanel";
import { CustomSelect, type CustomSelectOption } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useCareerRecommendations } from "../contexts/CareerRecommendationsContext";
import { useInterviewCoach } from "../contexts/InterviewContext";
import { useLearningRoadmaps } from "../contexts/LearningRoadmapsContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import { fetchServerHealth } from "../lib/api";
import {
  computeInterviewAnalytics,
  INTERVIEW_EDUCATIONAL_DISCLAIMER,
} from "../lib/interviewEngine";
import type { InterviewCategory } from "../types/domain";

type InterviewWorkspaceTab = "overview" | "practice" | "mock" | "analytics";

const WORKSPACE_TABS: {
  id: InterviewWorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "practice", label: "Practice Mode", icon: ClipboardCheck },
  { id: "mock", label: "Mock Interview", icon: MessageSquareCode },
  { id: "analytics", label: "History & Plan", icon: BarChart3 },
];

export function InterviewCoachPage() {
  const navigate = useNavigate();
  const {
    students,
    selectedStudentId,
    selectedStudent,
    setSelectedStudentId,
    loading: studentsLoading,
    error: studentsError,
    retryLoad: retryStudents,
  } = useStudents();
  const { getAnalysesForStudent } = useResumeAnalyses();
  const { getRecommendationsForStudent } = useCareerRecommendations();
  const { getRoadmapsForStudent } = useLearningRoadmaps();
  const {
    loading: interviewLoading,
    error: interviewError,
    getPracticeSessionsForStudent,
    getMockInterviewsForStudent,
    getEvaluationsForStudent,
    retryLoad: retryInterview,
  } = useInterviewCoach();

  const [activeTab, setActiveTab] = useState<InterviewWorkspaceTab>("overview");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [activePracticeSessionId, setActivePracticeSessionId] = useState<string | null>(null);
  const [activeMockId, setActiveMockId] = useState<string | null>(null);
  const [practiceCategoryHint, setPracticeCategoryHint] = useState<
    InterviewCategory | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((res) => {
        if (active) setAiConfigured(res.aiConfigured);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setActivePracticeSessionId(null);
    setActiveMockId(null);
    setPracticeCategoryHint(undefined);
  }, [selectedStudentId]);

  const studentOptions: CustomSelectOption[] = useMemo(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.fullName,
        badge: s.academicLevel,
        description: s.targetGoal || s.majorOrTrack || "No target role set",
      })),
    [students]
  );

  const studentResumes = getAnalysesForStudent(selectedStudent?.id ?? null);
  const latestResume = studentResumes[0] ?? null;

  const studentCareers = getRecommendationsForStudent(selectedStudent?.id ?? null);
  const latestCareerRec = studentCareers[0] ?? null;

  const studentRoadmaps = getRoadmapsForStudent(selectedStudent?.id ?? null);
  const latestRoadmap = studentRoadmaps[0] ?? null;

  const practiceSessions = getPracticeSessionsForStudent(selectedStudent?.id ?? null);
  const mockInterviews = getMockInterviewsForStudent(selectedStudent?.id ?? null);
  const evaluations = getEvaluationsForStudent(selectedStudent?.id ?? null);

  const analytics = useMemo(() => {
    if (!selectedStudent) return null;
    return computeInterviewAnalytics({
      student: selectedStudent,
      latestResume,
      latestCareerRec,
      latestRoadmap,
      practiceSessions,
      mockInterviews,
      evaluations,
    });
  }, [
    selectedStudent,
    latestResume,
    latestCareerRec,
    latestRoadmap,
    practiceSessions,
    mockInterviews,
    evaluations,
  ]);

  const targetRoleDisplay =
    selectedStudent?.targetGoal?.trim() ||
    latestCareerRec?.recommendations[0]?.title ||
    latestRoadmap?.careerTitle ||
    "Not specified yet";

  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "practice" | "mock";
      title: string;
      status: string;
      score: number | null;
      timestampMs: number;
    }> = [];

    for (const s of practiceSessions) {
      items.push({
        id: s.id,
        kind: "practice",
        title: s.title,
        status: s.status === "completed" ? "Completed" : "In Progress",
        score: s.averageScore,
        timestampMs: s.completedAtMs ?? s.startedAtMs,
      });
    }
    for (const m of mockInterviews) {
      items.push({
        id: m.id,
        kind: "mock",
        title: m.title,
        status:
          m.status === "completed"
            ? "Completed"
            : m.status === "exited"
              ? "Exited"
              : "In Progress",
        score: m.report?.overallScore ?? null,
        timestampMs: m.completedAtMs ?? m.startedAtMs,
      });
    }

    return items.sort((a, b) => b.timestampMs - a.timestampMs).slice(0, 5);
  }, [practiceSessions, mockInterviews]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <SectionHeader
        kicker="Module 7 · Readiness Simulation"
        title="AI Interview Preparation Assistant"
        description="Personalized technical & behavioral question drills, adaptive mock interviews, rubric-based answer coaching, and real-data readiness tracking."
        actions={
          students.length > 0 ? (
            <div className="w-full sm:w-72">
              <CustomSelect
                ariaLabel="Active student"
                value={selectedStudentId ?? ""}
                options={studentOptions}
                onChange={setSelectedStudentId}
                searchable
                searchPlaceholder="Switch student..."
                leadingIcon={Users}
                size="sm"
              />
            </div>
          ) : null
        }
      />

      {studentsLoading || interviewLoading ? (
        <LoadingState rows={4} label="Loading Interview Preparation workspace..." />
      ) : studentsError || interviewError ? (
        <ErrorState
          title="Unable to load Interview Preparation data"
          message={studentsError || interviewError || "Unexpected workspace error."}
          onRetry={() => {
            retryStudents();
            retryInterview();
          }}
        />
      ) : !selectedStudent || !analytics ? (
        <EmptyState
          icon={Users}
          title="Select or create a student profile"
          description="Interview preparation sessions, resume-grounded questions, and progress analytics are scoped to a student profile."
          action={
            <button
              type="button"
              onClick={() => navigate("/students")}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-medium text-white cursor-pointer"
            >
              Go to Student Profiles
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Editorial Tab Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <nav aria-label="Interview workspace sections" className="flex flex-wrap gap-2">
              {WORKSPACE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-[#7C3AED] text-white shadow-sm"
                        : "bg-[#15151C] text-[#A1A1AA] border border-white/[0.08] hover:text-[#F4F4F6] hover:border-white/[0.16]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            <span className="text-[11px] text-[#71717A] flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
              {aiConfigured === true
                ? "Gemini Live Evaluation Enabled"
                : aiConfigured === false
                  ? "Curated & Rubric Fallback Active"
                  : "Checking AI status..."}
            </span>
          </div>

          {/* TAB 1: INTERVIEW DASHBOARD */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Student Profile & Readiness Strip */}
              <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                      Active Candidate Context
                    </p>
                    <h2 className="font-display text-xl font-semibold text-[#F4F4F6]">
                      {selectedStudent.fullName}
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      {selectedStudent.academicLevel}
                      {selectedStudent.majorOrTrack ? ` · ${selectedStudent.majorOrTrack}` : ""}
                      {" · "}Target Role:{" "}
                      <span className="text-[#E4E4E7] font-medium">{targetRoleDisplay}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-xs font-semibold text-[#C4B5FD]">
                      <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
                      Prep Level: {analytics.interviewPrepLevel}
                    </span>
                  </div>
                </div>

                {/* Grounded Metrics Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4">
                    <p className="text-xs text-[#71717A]">Total Practice Questions</p>
                    <p className="font-display text-2xl font-bold text-[#F4F4F6] mt-1">
                      {analytics.totalPracticeQuestions}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] mt-1">
                      Answered across saved sets
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4">
                    <p className="text-xs text-[#71717A]">Completed Practice Sessions</p>
                    <p className="font-display text-2xl font-bold text-[#F4F4F6] mt-1">
                      {analytics.completedPracticeSessions}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] mt-1">
                      +{analytics.completedMockInterviews} mock interview(s) finished
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4">
                    <p className="text-xs text-[#71717A]">Average Evaluation Score</p>
                    {analytics.averageEvaluationScore !== null ? (
                      <>
                        <p className="font-display text-2xl font-bold text-[#E5C158] mt-1">
                          {analytics.averageEvaluationScore}/100
                        </p>
                        <p className="text-[11px] text-[#A1A1AA] mt-1">
                          Based on {analytics.totalScoredEvaluations} actual evaluation(s)
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-display text-base font-semibold text-[#A1A1AA] mt-2">
                          No scored evaluations yet
                        </p>
                        <p className="text-[11px] text-[#71717A] mt-1">
                          Submit answers to compute real average
                        </p>
                      </>
                    )}
                  </div>

                  <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4">
                    <p className="text-xs text-[#71717A]">Connected Context Sources</p>
                    <div className="mt-2 space-y-1 text-xs">
                      <p className="text-[#E4E4E7] flex items-center gap-1.5">
                        <FolderGit2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                        {latestResume
                          ? `${latestResume.flatSkills.length} skills · ${latestResume.projects.length} project(s)`
                          : "No resume analyzed yet"}
                      </p>
                      <p className="text-[#E4E4E7] flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
                        {latestCareerRec
                          ? `Top: ${latestCareerRec.recommendations[0]?.title}`
                          : "No career match saved"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Recommended Next Activity Banner */}
              <section className="rounded-xl bg-gradient-to-r from-[#7C3AED]/15 via-[#15151C] to-[#D4AF37]/10 border border-[#7C3AED]/35 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#C4B5FD]">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    Recommended Next Activity
                  </div>
                  <p className="text-sm text-[#F4F4F6] font-medium">
                    {analytics.recommendedNextActivity}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeCategoryHint(analytics.improvementPlan.suggestedNextCategory);
                      setActiveTab("practice");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer"
                  >
                    Start Practice Set
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("mock")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15151C] border border-white/[0.12] hover:border-[#D4AF37]/45 text-xs font-semibold text-[#E5C158] cursor-pointer"
                  >
                    Launch Mock Interview
                  </button>
                </div>
              </section>

              {/* Recent Sessions & Weak Areas */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#F4F4F6]">
                      Recent Interview Sessions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("analytics")}
                      className="text-xs text-[#A78BFA] hover:underline cursor-pointer"
                    >
                      View all history
                    </button>
                  </div>

                  {recentActivity.length === 0 ? (
                    <div className="rounded-lg bg-[#0E0E12] border border-white/[0.06] p-6 text-center space-y-2">
                      <p className="text-xs font-medium text-[#E4E4E7]">
                        No interview sessions started yet
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Generate a Practice Mode drill or start an AI Mock Interview to begin
                        tracking your progress.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {recentActivity.map((item) => (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F4F4F6] truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                              {item.kind === "mock" ? "Mock Interview" : "Practice Set"} ·{" "}
                              {item.status}
                              {item.score !== null ? ` · Score ${item.score}/100` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (item.kind === "practice") {
                                setActivePracticeSessionId(item.id);
                                setActiveTab("practice");
                              } else {
                                setActiveMockId(item.id);
                                setActiveTab("mock");
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#7C3AED]/15 border border-[#7C3AED]/30 text-[11px] font-medium text-[#C4B5FD] shrink-0 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Open
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#F4F4F6]">
                      Skill Areas Needing Improvement
                    </h3>
                    <Target className="w-4 h-4 text-[#D4AF37]" />
                  </div>

                  {analytics.skillAreasNeedingImprovement.length === 0 ? (
                    <div className="rounded-lg bg-[#0E0E12] border border-white/[0.06] p-6 text-center space-y-2">
                      <p className="text-xs font-medium text-[#E4E4E7]">
                        No recorded rubric gaps yet
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Weak areas appear here automatically from evaluated practice answers and
                        completed mock interview reports.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {analytics.skillAreasNeedingImprovement.map((weak, idx) => (
                        <div
                          key={`${weak.area}-${idx}`}
                          className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                            <div>
                              <p className="text-xs font-medium text-[#F4F4F6]">{weak.area}</p>
                              <p className="text-[11px] text-[#71717A] mt-0.5">
                                Noted in {weak.mentionCount} evaluation(s)
                              </p>
                            </div>
                          </div>
                          {weak.averageScore !== null && (
                            <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[11px] font-semibold text-[#E5C158]">
                              {weak.averageScore}/100
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Educational Disclaimer Footer */}
              <p className="text-[11px] text-[#71717A] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                {INTERVIEW_EDUCATIONAL_DISCLAIMER}
              </p>
            </div>
          )}

          {/* TAB 2: PRACTICE MODE */}
          {activeTab === "practice" && (
            <QuestionPracticePanel
              student={selectedStudent}
              latestResume={latestResume}
              latestCareerRec={latestCareerRec}
              aiConfigured={aiConfigured}
              activeSessionId={activePracticeSessionId}
              onSelectSessionId={setActivePracticeSessionId}
              initialCategory={practiceCategoryHint}
            />
          )}

          {/* TAB 3: MOCK INTERVIEW */}
          {activeTab === "mock" && (
            <MockInterviewPanel
              student={selectedStudent}
              latestResume={latestResume}
              latestCareerRec={latestCareerRec}
              activeMockId={activeMockId}
              onSelectMockId={setActiveMockId}
            />
          )}

          {/* TAB 4: HISTORY & IMPROVEMENT PLAN */}
          {activeTab === "analytics" && (
            <InterviewAnalyticsPanel
              student={selectedStudent}
              analytics={analytics}
              practiceSessions={practiceSessions}
              mockInterviews={mockInterviews}
              evaluations={evaluations}
              latestCareerRec={latestCareerRec}
              latestRoadmap={latestRoadmap}
              onOpenPracticeSession={(sessionId) => {
                setActivePracticeSessionId(sessionId);
                setActiveTab("practice");
              }}
              onOpenMockInterview={(mockId) => {
                setActiveMockId(mockId);
                setActiveTab("mock");
              }}
              onPracticeSuggestedCategory={(cat) => {
                setPracticeCategoryHint(cat);
                setActiveTab("practice");
              }}
            />
          )}
        </div>
      )}
    </motion.div>
  );
}

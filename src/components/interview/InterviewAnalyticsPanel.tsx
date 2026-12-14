import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Compass,
  ExternalLink,
  History,
  Play,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useInterviewCoach } from "../../contexts/InterviewContext";
import { useNotifications } from "../../contexts/NotificationContext";
import type { InterviewAnalyticsSummary } from "../../lib/interviewEngine";
import type {
  InterviewCategory,
  StudentCareerRecommendation,
  StudentInterviewEvaluation,
  StudentInterviewPracticeSession,
  StudentLearningRoadmap,
  StudentMockInterview,
  StudentProfile,
} from "../../types/domain";

interface InterviewAnalyticsPanelProps {
  student: StudentProfile;
  analytics: InterviewAnalyticsSummary;
  practiceSessions: StudentInterviewPracticeSession[];
  mockInterviews: StudentMockInterview[];
  evaluations: StudentInterviewEvaluation[];
  latestCareerRec: StudentCareerRecommendation | null;
  latestRoadmap: StudentLearningRoadmap | null;
  onOpenPracticeSession: (sessionId: string) => void;
  onOpenMockInterview: (mockId: string) => void;
  onPracticeSuggestedCategory: (category: InterviewCategory) => void;
}

export function InterviewAnalyticsPanel({
  student,
  analytics,
  practiceSessions,
  mockInterviews,
  evaluations,
  latestCareerRec,
  latestRoadmap,
  onOpenPracticeSession,
  onOpenMockInterview,
  onPracticeSuggestedCategory,
}: InterviewAnalyticsPanelProps) {
  const { notifyError, notifyInfo } = useNotifications();
  const { deletePracticeSession, deleteMockInterview, deleteEvaluation } =
    useInterviewCoach();

  const [historyFilter, setHistoryFilter] = useState<"practice" | "mock" | "evaluations">(
    "practice"
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDeletePractice = async (sessionId: string) => {
    setDeletingId(sessionId);
    try {
      await deletePracticeSession(student.id, sessionId);
      notifyInfo("Practice session deleted.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete practice session.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteMock = async (mockId: string) => {
    setDeletingId(mockId);
    try {
      await deleteMockInterview(student.id, mockId);
      notifyInfo("Mock interview deleted.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete mock interview.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteEvaluation = async (evalId: string) => {
    setDeletingId(evalId);
    try {
      await deleteEvaluation(student.id, evalId);
      notifyInfo("Evaluation record deleted.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete evaluation.");
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (ms?: number | null): string => {
    if (!ms || !Number.isFinite(ms)) return "Recent";
    return new Date(ms).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-6">
      {/* Analytics Charts (Rendered strictly from real stored scores) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                Score Trajectory
              </p>
              <h3 className="font-display text-base font-semibold text-[#F4F4F6] mt-0.5">
                Progress Over Time
              </h3>
            </div>
            <BarChart3 className="w-4 h-4 text-[#A78BFA]" />
          </div>

          {analytics.progressTimeline.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.progressTimeline}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0E0E12",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#F4F4F6",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#A78BFA"
                    strokeWidth={2.5}
                    dot={{ fill: "#D4AF37", r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 rounded-lg bg-[#0E0E12] border border-white/[0.06] flex flex-col items-center justify-center p-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-[#E4E4E7]">
                No scored sessions recorded yet
              </p>
              <p className="text-[11px] text-[#71717A] max-w-xs">
                Complete and evaluate a Practice Session or Mock Interview to populate your
                verified score progression chart.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                Topic Breakdown
              </p>
              <h3 className="font-display text-base font-semibold text-[#F4F4F6] mt-0.5">
                Category Performance
              </h3>
            </div>
            <BarChart3 className="w-4 h-4 text-[#D4AF37]" />
          </div>

          {analytics.categoryPerformance.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.categoryPerformance}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="category"
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 10 }}
                    tickFormatter={(val: string) =>
                      val.length > 14 ? `${val.slice(0, 12)}…` : val
                    }
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0E0E12",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#F4F4F6",
                    }}
                  />
                  <Bar dataKey="averageScore" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 rounded-lg bg-[#0E0E12] border border-white/[0.06] flex flex-col items-center justify-center p-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-[#E4E4E7]">
                No category evaluation scores yet
              </p>
              <p className="text-[11px] text-[#71717A] max-w-xs">
                Category bars appear strictly from evaluated answers stored in Firestore.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Personalized Improvement Plan */}
      <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
              Personalized Improvement Plan
            </p>
            <h3 className="font-display text-lg font-semibold text-[#F4F4F6] mt-0.5">
              Actionable Revision & Career Alignment
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-1">
              Synthesized from recorded answer evaluations
              {latestCareerRec?.recommendations[0]
                ? `, top career match (${latestCareerRec.recommendations[0].title})`
                : ""}
              {latestRoadmap ? `, and active roadmap (${latestRoadmap.title})` : ""}.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onPracticeSuggestedCategory(analytics.improvementPlan.suggestedNextCategory)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer"
          >
            Practice {analytics.improvementPlan.suggestedNextCategory}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#E5C158]">
              <BookOpen className="w-3.5 h-3.5" />
              Concepts to Revise
            </div>
            {analytics.improvementPlan.conceptsToRevise.length > 0 ? (
              <ul className="space-y-1.5 text-[#D4D4D8] list-disc list-inside">
                {analytics.improvementPlan.conceptsToRevise.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[#71717A]">
                Complete answer evaluations to surface specific missing concepts here.
              </p>
            )}
          </div>

          <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#A78BFA]">
              <Compass className="w-3.5 h-3.5" />
              Priority Technical Topics
            </div>
            {analytics.improvementPlan.technicalTopics.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {analytics.improvementPlan.technicalTopics.map((t, i) => (
                  <span
                    key={i}
                    className="px-2 py-1 rounded bg-[#15151C] border border-white/[0.08] text-[#E4E4E7]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[#71717A]">
                Run a Resume Analysis or Career Recommendation to populate target skill gaps.
              </p>
            )}
          </div>

          <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
            <div className="font-semibold text-[#F4F4F6]">Communication Guidance</div>
            {analytics.improvementPlan.communicationTips.length > 0 ? (
              <ul className="space-y-1.5 text-[#D4D4D8] list-disc list-inside">
                {analytics.improvementPlan.communicationTips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[#71717A]">
                Practice explaining definitions, tradeoffs, and measurable outcomes clearly.
              </p>
            )}
          </div>
        </div>

        {/* Verified Learning Resources */}
        {analytics.improvementPlan.recommendedResources.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-[#E4E4E7]">
              Verified Learning Resources for Your Gaps
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {analytics.improvementPlan.recommendedResources.map((res) => (
                <a
                  key={res.id}
                  href={res.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group rounded-lg bg-[#0E0E12] border border-white/[0.08] hover:border-[#7C3AED]/45 p-3.5 transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F4F4F6] group-hover:text-[#C4B5FD]">
                        {res.title}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] mt-1">
                      {res.provider} · {res.difficultyLevel} · {res.resourceType}
                    </p>
                  </div>
                  <span className="text-[10px] text-[#D4AF37]">
                    Covers: {res.skillTags.slice(0, 3).join(", ")}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Interview History Table / List */}
      <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="font-display text-base font-semibold text-[#F4F4F6]">
              Saved Interview History
            </h3>
          </div>

          <div className="inline-flex rounded-lg bg-[#0E0E12] border border-white/[0.08] p-1">
            {(
              [
                ["practice", `Practice (${practiceSessions.length})`],
                ["mock", `Mock (${mockInterviews.length})`],
                ["evaluations", `Evaluations (${evaluations.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHistoryFilter(key)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  historyFilter === key
                    ? "bg-[#7C3AED] text-white"
                    : "text-[#A1A1AA] hover:text-[#F4F4F6]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {historyFilter === "practice" && (
          <div className="space-y-2.5">
            {practiceSessions.length === 0 ? (
              <p className="text-xs text-[#71717A] py-6 text-center">
                No practice sessions recorded for {student.fullName} yet.
              </p>
            ) : (
              practiceSessions.map((session) => (
                <div
                  key={session.id}
                  className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F4F4F6]">
                        {session.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          session.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-[#D4AF37]/15 text-[#E5C158]"
                        }`}
                      >
                        {session.status === "completed" ? "Completed" : "In Progress"}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">
                      {formatDate(session.completedAtMs ?? session.startedAtMs)} ·{" "}
                      {session.answeredCount}/{session.totalQuestions} answered ·{" "}
                      {session.averageScore !== null
                        ? `Avg Score: ${session.averageScore}/100`
                        : "Not yet scored"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPracticeSession(session.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-xs font-medium text-[#C4B5FD] cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      {session.status === "completed" ? "Review" : "Resume"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === session.id}
                      onClick={() => handleDeletePractice(session.id)}
                      aria-label={`Delete ${session.title}`}
                      className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {historyFilter === "mock" && (
          <div className="space-y-2.5">
            {mockInterviews.length === 0 ? (
              <p className="text-xs text-[#71717A] py-6 text-center">
                No mock interviews recorded for {student.fullName} yet.
              </p>
            ) : (
              mockInterviews.map((mock) => (
                <div
                  key={mock.id}
                  className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F4F4F6]">
                        {mock.title}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/[0.05] text-[10px] text-[#A1A1AA]">
                        {mock.interviewType} · {mock.difficulty}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          mock.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : mock.status === "exited"
                              ? "bg-white/[0.08] text-[#A1A1AA]"
                              : "bg-[#D4AF37]/15 text-[#E5C158]"
                        }`}
                      >
                        {mock.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">
                      {formatDate(mock.completedAtMs ?? mock.startedAtMs)} ·{" "}
                      {mock.turns.length} turn(s) recorded
                      {mock.report?.overallScore !== null &&
                      mock.report?.overallScore !== undefined
                        ? ` · Report Score: ${mock.report.overallScore}/100`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenMockInterview(mock.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-xs font-medium text-[#C4B5FD] cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      {mock.status === "in_progress" ? "Resume" : "View Report"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === mock.id}
                      onClick={() => handleDeleteMock(mock.id)}
                      aria-label={`Delete ${mock.title}`}
                      className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {historyFilter === "evaluations" && (
          <div className="space-y-2.5">
            {evaluations.length === 0 ? (
              <p className="text-xs text-[#71717A] py-6 text-center">
                No individual answer evaluations saved for {student.fullName} yet.
              </p>
            ) : (
              evaluations.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#C4B5FD]">
                          {ev.category} · {ev.difficulty}
                        </span>
                        <span className="text-[11px] text-[#71717A]">
                          {ev.evaluation.evaluationMode === "gemini"
                            ? "Gemini AI"
                            : ev.evaluation.evaluationMode === "pending_evaluation"
                              ? "Pending Evaluation"
                              : "Rubric Fallback"}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#F4F4F6]">{ev.questionText}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {ev.evaluation.overallScore !== null && (
                        <span className="px-2.5 py-1 rounded bg-[#7C3AED]/15 text-xs font-semibold text-[#F4F4F6]">
                          {ev.evaluation.overallScore}/100
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={deletingId === ev.id}
                        onClick={() => handleDeleteEvaluation(ev.id)}
                        aria-label="Delete evaluation"
                        className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {ev.evaluation.strengths.length > 0 && (
                    <p className="text-[11px] text-emerald-300/90">
                      Strengths: {ev.evaluation.strengths.slice(0, 2).join(" · ")}
                    </p>
                  )}
                  {ev.evaluation.missingConcepts.length > 0 && (
                    <p className="text-[11px] text-[#E5C158]/90">
                      To Revise: {ev.evaluation.missingConcepts.slice(0, 2).join(" · ")}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

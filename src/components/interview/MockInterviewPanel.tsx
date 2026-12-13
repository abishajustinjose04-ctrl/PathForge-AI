import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  LogOut,
  MessageSquarePlus,
  Play,
  Sparkles,
  Target,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";
import {
  INTERVIEW_DIFFICULTIES,
  MOCK_INTERVIEW_TYPES,
} from "../../data/interviewQuestions";
import { useInterviewCoach } from "../../contexts/InterviewContext";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  generateInterviewQuestionsApi,
  generateMockFollowUpApi,
  generateMockInterviewReportApi,
  InterviewApiError,
} from "../../lib/api";
import {
  buildCuratedMockQuestionSet,
  buildDeterministicMockFollowUp,
  buildDeterministicMockReport,
} from "../../lib/interviewEngine";
import type {
  InterviewDifficulty,
  InterviewGenerationMode,
  InterviewQuestionItem,
  MockInterviewReport,
  MockInterviewTurn,
  MockInterviewType,
  StudentCareerRecommendation,
  StudentMockInterview,
  StudentProfile,
  StudentResumeAnalysis,
} from "../../types/domain";

interface MockInterviewPanelProps {
  student: StudentProfile;
  latestResume: StudentResumeAnalysis | null;
  latestCareerRec: StudentCareerRecommendation | null;
  activeMockId: string | null;
  onSelectMockId: (id: string | null) => void;
}

const MOCK_COUNT_OPTIONS: CustomSelectOption[] = [
  { value: "3", label: "3 Core Questions", description: "Focused 10-minute mock screening" },
  { value: "4", label: "4 Core Questions", description: "Balanced mock interview round" },
  { value: "5", label: "5 Core Questions", description: "Full mock technical/behavioral panel" },
  { value: "6", label: "6 Core Questions", description: "Comprehensive deep simulation" },
];

export function MockInterviewPanel({
  student,
  latestResume,
  latestCareerRec,
  activeMockId,
  onSelectMockId,
}: MockInterviewPanelProps) {
  const { notifyError, notifyInfo, notifySuccess, notifyWarning } = useNotifications();
  const {
    getMockInterviewsForStudent,
    createMockInterview,
    updateMockInterview,
  } = useInterviewCoach();

  const mockInterviews = getMockInterviewsForStudent(student.id);
  const activeMock: StudentMockInterview | null = useMemo(
    () => (activeMockId ? mockInterviews.find((m) => m.id === activeMockId) ?? null : null),
    [activeMockId, mockInterviews]
  );

  const defaultRole =
    student.targetGoal?.trim() ||
    latestCareerRec?.recommendations[0]?.title ||
    "Software Engineer";

  const [targetRole, setTargetRole] = useState(defaultRole);
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>("Intermediate");
  const [interviewType, setInterviewType] = useState<MockInterviewType>("Mixed");
  const [questionCount, setQuestionCount] = useState("4");
  const [starting, setStarting] = useState(false);

  // Live mock runner local state
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [pendingFollowUp, setPendingFollowUp] = useState<{
    questionText: string;
    focusTopic: string;
    parentQuestionId: string;
  } | null>(null);
  const [requestingFollowUp, setRequestingFollowUp] = useState(false);
  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [finishingMock, setFinishingMock] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    setTargetRole(defaultRole);
  }, [student.id, defaultRole]);

  useEffect(() => {
    setCurrentAnswer("");
    setPendingFollowUp(null);
    setShowExitConfirm(false);
  }, [activeMockId]);

  const difficultyOptions: CustomSelectOption[] = useMemo(
    () =>
      INTERVIEW_DIFFICULTIES.map((d) => ({
        value: d,
        label: d,
      })),
    []
  );

  const mockTypeOptions: CustomSelectOption[] = useMemo(
    () =>
      MOCK_INTERVIEW_TYPES.map((t) => ({
        value: t.value,
        label: t.label,
        description: t.description,
      })),
    []
  );

  const resumeProjects = latestResume?.projects ?? [];
  const resumeSkills = useMemo(() => {
    if (!latestResume) return student.careerInterests ?? [];
    return Array.from(
      new Set([
        ...latestResume.flatSkills,
        ...latestResume.technicalSkills.map((s) => s.name),
      ])
    ).slice(0, 20);
  }, [latestResume, student.careerInterests]);

  const inProgressMocks = useMemo(
    () => mockInterviews.filter((m) => m.status === "in_progress"),
    [mockInterviews]
  );

  const handleStartMockInterview = async () => {
    const cleanRole = targetRole.trim() || "Software Engineer";
    const count = Number(questionCount) || 4;
    setStarting(true);

    let questions: InterviewQuestionItem[] = [];
    let generationMode: InterviewGenerationMode = "curated_fallback";
    let modelUsed = "curated-question-bank";

    try {
      const primaryCategory =
        interviewType === "HR"
          ? "HR Questions"
          : interviewType === "Behavioral"
            ? "Behavioral Questions"
            : "Programming Fundamentals";

      const apiRes = await generateInterviewQuestionsApi({
        category: primaryCategory,
        difficulty,
        targetRole: cleanRole,
        count,
        mockType: interviewType,
        studentContext: `Student: ${student.fullName} (${student.academicLevel})`,
        skills: resumeSkills,
        projects: resumeProjects.map((p) => ({
          name: p.name,
          description: p.description,
          technologies: p.technologies,
        })),
      });
      questions = apiRes.questions;
      generationMode = "gemini";
      modelUsed = apiRes.modelUsed;
    } catch {
      questions = buildCuratedMockQuestionSet({
        interviewType,
        difficulty,
        targetRole: cleanRole,
        projects: resumeProjects,
        count,
      });
      generationMode = "curated_fallback";
      modelUsed = "curated-question-bank";
    }

    try {
      const mockId = await createMockInterview(student.id, {
        title: `${interviewType} Mock · ${cleanRole}`,
        targetRole: cleanRole,
        difficulty,
        interviewType,
        questionCount: questions.length,
        status: "in_progress",
        questions,
        turns: [],
        currentQuestionIndex: 0,
        generationMode,
        modelUsed,
        report: null,
        startedAtMs: Date.now(),
        completedAtMs: null,
      });
      onSelectMockId(mockId);
      notifySuccess(
        `Started ${interviewType} mock interview (${
          generationMode === "gemini" ? "Gemini AI" : "Curated Fallback"
        }).`
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not start mock interview.");
    } finally {
      setStarting(false);
    }
  };

  const currentCoreQuestion =
    activeMock && activeMock.currentQuestionIndex < activeMock.questions.length
      ? activeMock.questions[activeMock.currentQuestionIndex]
      : null;

  const activePromptText = pendingFollowUp
    ? pendingFollowUp.questionText
    : currentCoreQuestion?.question ?? "";

  const handleSubmitAndAskFollowUp = async () => {
    if (!activeMock || !currentCoreQuestion) return;
    const answerText = currentAnswer.trim();
    if (!answerText) {
      notifyWarning("Write an answer before generating a follow-up question.");
      return;
    }

    setRequestingFollowUp(true);
    try {
      const newTurn: MockInterviewTurn = {
        id: `turn-${Date.now()}`,
        questionIndex: activeMock.currentQuestionIndex,
        questionId: currentCoreQuestion.id,
        questionText: currentCoreQuestion.question,
        category: currentCoreQuestion.category,
        difficulty: currentCoreQuestion.difficulty,
        isFollowUp: false,
        studentAnswer: answerText,
        answeredAtMs: Date.now(),
      };
      const updatedTurns = [...activeMock.turns, newTurn];

      let followUpQuestion = "";
      let focusTopic = "Follow-Up Probe";
      try {
        const res = await generateMockFollowUpApi({
          targetRole: activeMock.targetRole,
          interviewType: activeMock.interviewType,
          category: currentCoreQuestion.category,
          difficulty: currentCoreQuestion.difficulty,
          previousQuestion: currentCoreQuestion.question,
          previousAnswer: answerText,
          recentTurns: updatedTurns.slice(-3).map((t) => ({
            questionText: t.questionText,
            studentAnswer: t.studentAnswer,
          })),
        });
        followUpQuestion = res.followUpQuestion;
        focusTopic = res.focusTopic;
      } catch {
        followUpQuestion = buildDeterministicMockFollowUp({
          previousQuestion: currentCoreQuestion.question,
          previousAnswer: answerText,
          category: currentCoreQuestion.category,
        });
      }

      await updateMockInterview(student.id, activeMock.id, {
        turns: updatedTurns,
        currentQuestionIndex: activeMock.currentQuestionIndex,
        status: "in_progress",
        report: null,
        completedAtMs: null,
      });

      setCurrentAnswer("");
      setPendingFollowUp({
        questionText: followUpQuestion,
        focusTopic,
        parentQuestionId: currentCoreQuestion.id,
      });
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not save response.");
    } finally {
      setRequestingFollowUp(false);
    }
  };

  const handleSubmitAndNextQuestion = async () => {
    if (!activeMock || !currentCoreQuestion) return;
    const answerText = currentAnswer.trim();
    if (!answerText) {
      notifyWarning("Please enter your response before advancing.");
      return;
    }

    setSubmittingTurn(true);
    try {
      const turn: MockInterviewTurn = {
        id: `turn-${Date.now()}`,
        questionIndex: activeMock.currentQuestionIndex,
        questionId: pendingFollowUp
          ? `${pendingFollowUp.parentQuestionId}-fu`
          : currentCoreQuestion.id,
        questionText: activePromptText,
        category: currentCoreQuestion.category,
        difficulty: currentCoreQuestion.difficulty,
        isFollowUp: Boolean(pendingFollowUp),
        ...(pendingFollowUp
          ? { followUpToQuestionId: pendingFollowUp.parentQuestionId }
          : {}),
        studentAnswer: answerText,
        answeredAtMs: Date.now(),
      };

      const updatedTurns = [...activeMock.turns, turn];
      const nextIndex = activeMock.currentQuestionIndex + 1;

      await updateMockInterview(student.id, activeMock.id, {
        turns: updatedTurns,
        currentQuestionIndex: nextIndex,
        status: "in_progress",
        report: null,
        completedAtMs: null,
      });

      setCurrentAnswer("");
      setPendingFollowUp(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Could not save answer.");
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleCompleteMockAndGenerateReport = async () => {
    if (!activeMock) return;
    let turnsToEvaluate = [...activeMock.turns];

    // Save any unsubmitted draft answer on screen before completing
    if (currentCoreQuestion && currentAnswer.trim()) {
      turnsToEvaluate.push({
        id: `turn-${Date.now()}`,
        questionIndex: activeMock.currentQuestionIndex,
        questionId: pendingFollowUp
          ? `${pendingFollowUp.parentQuestionId}-fu`
          : currentCoreQuestion.id,
        questionText: activePromptText,
        category: currentCoreQuestion.category,
        difficulty: currentCoreQuestion.difficulty,
        isFollowUp: Boolean(pendingFollowUp),
        ...(pendingFollowUp
          ? { followUpToQuestionId: pendingFollowUp.parentQuestionId }
          : {}),
        studentAnswer: currentAnswer.trim(),
        answeredAtMs: Date.now(),
      });
    }

    if (turnsToEvaluate.length === 0) {
      notifyWarning("Submit at least one answer before finishing the mock interview.");
      return;
    }

    setFinishingMock(true);
    let report: MockInterviewReport;
    try {
      report = await generateMockInterviewReportApi({
        targetRole: activeMock.targetRole,
        interviewType: activeMock.interviewType,
        difficulty: activeMock.difficulty,
        turns: turnsToEvaluate.map((t) => ({
          questionText: t.questionText,
          category: t.category,
          difficulty: t.difficulty,
          isFollowUp: t.isFollowUp,
          studentAnswer: t.studentAnswer,
        })),
      });
    } catch (err) {
      const reason =
        err instanceof InterviewApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Gemini report generation unavailable";
      report = buildDeterministicMockReport({
        targetRole: activeMock.targetRole,
        interviewType: activeMock.interviewType,
        turns: turnsToEvaluate,
        fallbackReason: reason,
      });
    }

    try {
      await updateMockInterview(student.id, activeMock.id, {
        turns: turnsToEvaluate,
        currentQuestionIndex: activeMock.questions.length,
        status: "completed",
        report,
        completedAtMs: Date.now(),
      });
      setCurrentAnswer("");
      setPendingFollowUp(null);
      notifySuccess("Mock interview report generated and saved.", "Mock Completed");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to save mock report.");
    } finally {
      setFinishingMock(false);
    }
  };

  const handleConfirmExit = async (markExited: boolean) => {
    if (!activeMock) return;
    try {
      if (markExited) {
        await updateMockInterview(student.id, activeMock.id, {
          turns: activeMock.turns,
          currentQuestionIndex: activeMock.currentQuestionIndex,
          status: "exited",
          report: activeMock.report,
          completedAtMs: Date.now(),
        });
        notifyInfo("Mock interview exited. Answered turns remain preserved in history.");
      } else {
        notifyInfo("Mock interview paused. You can resume anytime from your active session.");
      }
      setShowExitConfirm(false);
      onSelectMockId(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to exit mock interview.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Setup & Resume Section */}
      {!activeMock && (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
              AI Mock Interview Simulation
            </p>
            <h3 className="font-display text-lg font-semibold text-[#F4F4F6] mt-0.5">
              Start a Structured Mock Interview
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-1">
              Simulates a step-by-step Technical, Behavioral, HR, or Mixed panel with optional
              contextual follow-up questions and a comprehensive post-session coaching report.
            </p>
          </div>

          {inProgressMocks.length > 0 && (
            <div className="rounded-lg bg-[#7C3AED]/10 border border-[#7C3AED]/35 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#C4B5FD]">
                  Unfinished Mock Interview Available
                </p>
                <p className="text-xs text-[#D4D4D8] mt-0.5">
                  {inProgressMocks[0].title} · {inProgressMocks[0].turns.length} response(s) saved
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectMockId(inProgressMocks[0].id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] text-xs font-semibold text-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Resume Session
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#E4E4E7]">Target Role</label>
              <div className="relative flex items-center">
                <Target className="w-4 h-4 text-[#D4AF37] absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  maxLength={120}
                  className="w-full rounded-lg bg-[#0E0E12] border border-white/[0.11] pl-9 pr-3 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#E4E4E7]">Interview Type</label>
              <CustomSelect
                ariaLabel="Mock interview type"
                value={interviewType}
                options={mockTypeOptions}
                onChange={(val) => setInterviewType(val as MockInterviewType)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#E4E4E7]">Difficulty</label>
              <CustomSelect
                ariaLabel="Mock difficulty"
                value={difficulty}
                options={difficultyOptions}
                onChange={(val) => setDifficulty(val as InterviewDifficulty)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#E4E4E7]">Question Count</label>
              <CustomSelect
                ariaLabel="Mock question count"
                value={questionCount}
                options={MOCK_COUNT_OPTIONS}
                onChange={setQuestionCount}
              />
            </div>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={starting}
              onClick={handleStartMockInterview}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {starting ? "Preparing Mock Panel..." : "Generate & Start Mock Interview"}
            </button>
          </div>
        </section>
      )}

      {/* Live Mock Interview Runner */}
      {activeMock && activeMock.status === "in_progress" && (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-[11px] font-medium text-[#C4B5FD]">
                  {activeMock.interviewType}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#D4AF37]/12 border border-[#D4AF37]/30 text-[11px] font-medium text-[#E5C158]">
                  {activeMock.difficulty}
                </span>
                <span className="text-[11px] text-[#71717A]">
                  {activeMock.generationMode === "gemini" ? "Gemini AI" : "Curated Fallback"}
                </span>
              </div>
              <h3 className="font-display text-lg font-semibold text-[#F4F4F6] mt-1">
                {activeMock.title}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#A1A1AA]">
                Question{" "}
                {Math.min(activeMock.currentQuestionIndex + 1, activeMock.questions.length)} of{" "}
                {activeMock.questions.length}
              </span>
              <button
                type="button"
                onClick={() => setShowExitConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E0E12] border border-white/[0.12] hover:border-red-500/40 text-xs text-[#E4E4E7] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Exit Session
              </button>
            </div>
          </div>

          {showExitConfirm && (
            <div className="rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-[#E5C158]">
                    Leave this live mock interview?
                  </p>
                  <p className="text-[#D4D4D8]">
                    Your {activeMock.turns.length} submitted answer(s) are already saved. Choose
                    whether to pause (resume later) or close this session as Exited.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleConfirmExit(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#7C3AED] text-xs font-semibold text-white cursor-pointer"
                >
                  Save & Pause (Resume Later)
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmExit(true)}
                  className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-xs font-semibold text-red-200 cursor-pointer"
                >
                  Mark as Exited
                </button>
                <button
                  type="button"
                  onClick={() => setShowExitConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs text-[#E4E4E7] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Transcript History */}
          {activeMock.turns.length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              <p className="text-[11px] uppercase tracking-wider text-[#71717A] font-medium">
                Previous Turns ({activeMock.turns.length})
              </p>
              {activeMock.turns.map((turn, idx) => (
                <div
                  key={turn.id}
                  className="rounded-lg bg-[#0E0E12] border border-white/[0.06] p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 text-[#A78BFA] font-medium">
                    <span>
                      Turn {idx + 1} · {turn.category}
                    </span>
                    {turn.isFollowUp && (
                      <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 text-[#E5C158] text-[10px]">
                        Follow-Up
                      </span>
                    )}
                  </div>
                  <p className="text-[#F4F4F6]">{turn.questionText}</p>
                  <p className="text-[#A1A1AA] border-l-2 border-[#7C3AED]/40 pl-2.5">
                    {turn.studentAnswer}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Current Prompt or Ready-to-Submit */}
          {currentCoreQuestion ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-[#0E0E12] border border-[#7C3AED]/30 p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#D4AF37]">
                    {pendingFollowUp
                      ? `Adaptive Follow-Up · ${pendingFollowUp.focusTopic}`
                      : `${currentCoreQuestion.category} · ${currentCoreQuestion.focusTopic}`}
                  </span>
                </div>
                <p className="text-base font-medium text-[#F4F4F6] leading-relaxed">
                  {activePromptText}
                </p>
              </div>

              <textarea
                rows={5}
                value={currentAnswer}
                onChange={(e) => setCurrentAnswer(e.target.value)}
                placeholder="Type your response as you would explain it to an interviewer..."
                maxLength={5000}
                className="w-full rounded-lg bg-[#0E0E12] border border-white/[0.11] px-3.5 py-3 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {!pendingFollowUp && (
                    <button
                      type="button"
                      disabled={requestingFollowUp || submittingTurn || !currentAnswer.trim()}
                      onClick={handleSubmitAndAskFollowUp}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 hover:bg-[#D4AF37]/25 disabled:opacity-40 text-xs font-semibold text-[#E5C158] cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      {requestingFollowUp
                        ? "Generating Follow-Up..."
                        : "Submit & Ask Follow-Up"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={submittingTurn || requestingFollowUp || !currentAnswer.trim()}
                    onClick={handleSubmitAndNextQuestion}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.12] disabled:opacity-40 text-xs font-semibold text-[#F4F4F6] cursor-pointer"
                  >
                    {submittingTurn
                      ? "Saving..."
                      : activeMock.currentQuestionIndex + 1 >= activeMock.questions.length
                        ? "Save Final Answer"
                        : "Submit & Next Question"}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={finishingMock || (activeMock.turns.length === 0 && !currentAnswer.trim())}
                  onClick={handleCompleteMockAndGenerateReport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {finishingMock ? "Generating Final Report..." : "Finish & Generate Report"}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-[#0E0E12] border border-emerald-500/30 p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-[#F4F4F6]">
                All {activeMock.questions.length} core questions have been answered!
              </p>
              <p className="text-xs text-[#A1A1AA]">
                Submit the session to generate your detailed strengths, revision concepts, and
                communication report.
              </p>
              <button
                type="button"
                disabled={finishingMock}
                onClick={handleCompleteMockAndGenerateReport}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-sm font-semibold text-white cursor-pointer"
              >
                <Award className="w-4 h-4" />
                {finishingMock ? "Generating Final Report..." : "Generate Mock Interview Report"}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Completed Mock Report View */}
      {activeMock && activeMock.status !== "in_progress" && (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                {activeMock.report?.evaluationMode === "gemini"
                  ? `Gemini Mock Interview Report (${activeMock.report.modelUsed})`
                  : "Mock Interview Coaching Report"}
              </p>
              <h3 className="font-display text-lg font-semibold text-[#F4F4F6] mt-0.5">
                {activeMock.title}
              </h3>
            </div>
            <div className="flex items-center gap-3">
              {activeMock.report?.overallScore !== null &&
                activeMock.report?.overallScore !== undefined && (
                  <span className="px-3 py-1.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-sm font-bold text-[#F4F4F6]">
                    Overall: {activeMock.report.overallScore}/100
                  </span>
                )}
              <button
                type="button"
                onClick={() => onSelectMockId(null)}
                className="px-3 py-1.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-xs font-medium text-[#E4E4E7] cursor-pointer"
              >
                New Mock Interview
              </button>
            </div>
          </div>

          {activeMock.report ? (
            <div className="space-y-5">
              <p className="text-sm text-[#D4D4D8] leading-relaxed">
                {activeMock.report.summary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
                  <p className="font-semibold text-emerald-400">Key Strengths</p>
                  <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                    {activeMock.report.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
                  <p className="font-semibold text-[#A78BFA]">Areas for Improvement</p>
                  <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                    {activeMock.report.areasForImprovement.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
                  <p className="font-semibold text-[#E5C158]">Concepts to Revise</p>
                  <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                    {activeMock.report.conceptsToRevise.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-4 space-y-2">
                  <p className="font-semibold text-[#F4F4F6]">Communication Feedback</p>
                  <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                    {activeMock.report.communicationFeedback.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-[#A78BFA] pt-1">
                    Recommended Next Focus: {activeMock.report.recommendedNextCategory}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#71717A] italic">
                {activeMock.report.educationalNotice}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#A1A1AA]">
              This session was closed before generating a final report. {activeMock.turns.length}{" "}
              turn(s) remain preserved.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

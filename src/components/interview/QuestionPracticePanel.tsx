import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  FolderGit2,
  Play,
  Save,
  Sparkles,
  Target,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";
import {
  INTERVIEW_CATEGORIES,
  INTERVIEW_DIFFICULTIES,
} from "../../data/interviewQuestions";
import { useInterviewCoach } from "../../contexts/InterviewContext";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  evaluateInterviewAnswerApi,
  generateInterviewQuestionsApi,
  InterviewApiError,
} from "../../lib/api";
import {
  buildDeterministicRubricEvaluation,
  INTERVIEW_EDUCATIONAL_DISCLAIMER,
  selectCuratedQuestions,
} from "../../lib/interviewEngine";
import type {
  InterviewAnswerEvaluationPayload,
  InterviewCategory,
  InterviewDifficulty,
  InterviewGenerationMode,
  InterviewQuestionItem,
  PracticeQuestionAttempt,
  StudentCareerRecommendation,
  StudentInterviewPracticeSession,
  StudentProfile,
  StudentResumeAnalysis,
} from "../../types/domain";

interface QuestionPracticePanelProps {
  student: StudentProfile;
  latestResume: StudentResumeAnalysis | null;
  latestCareerRec: StudentCareerRecommendation | null;
  aiConfigured: boolean | null;
  activeSessionId: string | null;
  onSelectSessionId: (id: string | null) => void;
  initialCategory?: InterviewCategory;
}

const QUESTION_COUNT_OPTIONS: CustomSelectOption[] = [
  { value: "3", label: "3 Questions", description: "Quick focused drill (~10 mins)" },
  { value: "4", label: "4 Questions", description: "Balanced practice round" },
  { value: "5", label: "5 Questions", description: "Standard interview set" },
  { value: "6", label: "6 Questions", description: "Extended topic coverage" },
  { value: "8", label: "8 Questions", description: "Deep practice marathon" },
];

const TIMER_OPTIONS: CustomSelectOption[] = [
  { value: "0", label: "Untimed Practice", description: "Take time to structure detailed answers" },
  { value: "5", label: "5 Minutes", description: "Rapid recall sprint" },
  { value: "10", label: "10 Minutes", description: "Short technical screen pace" },
  { value: "15", label: "15 Minutes", description: "Standard round timer" },
  { value: "25", label: "25 Minutes", description: "Deep-dive practice block" },
];

const EVAL_FALLBACK_OPTIONS: CustomSelectOption[] = [
  {
    value: "rubric",
    label: "Deterministic Rubric Evaluation",
    description: "Score and feedback generated locally when Gemini AI is unavailable",
  },
  {
    value: "pending",
    label: "Save as Pending Evaluation",
    description: "Record your answer without scoring until AI evaluation is available",
  },
];

export function QuestionPracticePanel({
  student,
  latestResume,
  latestCareerRec,
  aiConfigured,
  activeSessionId,
  onSelectSessionId,
  initialCategory,
}: QuestionPracticePanelProps) {
  const { notifyError, notifyInfo, notifySuccess, notifyWarning } = useNotifications();
  const {
    getPracticeSessionsForStudent,
    getEvaluationsForStudent,
    createQuestionSet,
    createPracticeSession,
    updatePracticeSession,
    createEvaluation,
  } = useInterviewCoach();

  const practiceSessions = getPracticeSessionsForStudent(student.id);
  const evaluations = getEvaluationsForStudent(student.id);

  const defaultRole =
    student.targetGoal?.trim() ||
    latestCareerRec?.recommendations[0]?.title ||
    "Software Engineer";

  const [category, setCategory] = useState<InterviewCategory>(
    initialCategory ?? "Programming Fundamentals"
  );
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>("Intermediate");
  const [targetRole, setTargetRole] = useState<string>(defaultRole);
  const [questionCount, setQuestionCount] = useState<string>("4");
  const [timerMinutes, setTimerMinutes] = useState<string>("0");
  const [customProjectDescription, setCustomProjectDescription] = useState<string>("");
  const [fallbackEvalPref, setFallbackEvalPref] = useState<"rubric" | "pending">("rubric");

  const [generating, setGenerating] = useState(false);
  const [generationNotice, setGenerationNotice] = useState<string | null>(null);
  const [projectInputRequiredMsg, setProjectInputRequiredMsg] = useState<string | null>(null);

  // Active session runner state
  const activeSession: StudentInterviewPracticeSession | null = useMemo(() => {
    if (!activeSessionId) return null;
    return practiceSessions.find((s) => s.id === activeSessionId) ?? null;
  }, [activeSessionId, practiceSessions]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [reviewFlags, setReviewFlags] = useState<Record<string, boolean>>({});
  const [evalByQuestionId, setEvalByQuestionId] = useState<
    Record<string, InterviewAnswerEvaluationPayload>
  >({});
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [evaluatingCurrent, setEvaluatingCurrent] = useState(false);
  const [finishingSession, setFinishingSession] = useState(false);
  const [showUnansweredConfirm, setShowUnansweredConfirm] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (initialCategory) {
      setCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    setTargetRole(defaultRole);
  }, [student.id, defaultRole]);

  // Sync runner state whenever activeSession changes
  useEffect(() => {
    if (!activeSession) {
      setCurrentIdx(0);
      setDraftAnswers({});
      setReviewFlags({});
      setEvalByQuestionId({});
      setShowUnansweredConfirm(false);
      setSecondsLeft(null);
      return;
    }

    const ansMap: Record<string, string> = {};
    const revMap: Record<string, boolean> = {};
    for (const att of activeSession.attempts) {
      ansMap[att.questionId] = att.answerText;
      revMap[att.questionId] = att.markedForReview;
    }
    setDraftAnswers(ansMap);
    setReviewFlags(revMap);

    const evMap: Record<string, InterviewAnswerEvaluationPayload> = {};
    for (const ev of evaluations) {
      if (ev.sessionId === activeSession.id) {
        evMap[ev.questionId] = ev.evaluation;
      }
    }
    setEvalByQuestionId(evMap);
    setCurrentIdx(0);
    setShowUnansweredConfirm(false);

    if (
      activeSession.status === "in_progress" &&
      typeof activeSession.timerMinutes === "number" &&
      activeSession.timerMinutes > 0
    ) {
      const elapsedSec = Math.floor((Date.now() - activeSession.startedAtMs) / 1000);
      const totalSec = activeSession.timerMinutes * 60;
      setSecondsLeft(Math.max(0, totalSec - elapsedSec));
    } else {
      setSecondsLeft(null);
    }
  }, [activeSession?.id]);

  // Optional countdown tick
  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0 || activeSession?.status !== "in_progress") {
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, activeSession?.status]);

  const categoryOptions: CustomSelectOption[] = useMemo(
    () =>
      INTERVIEW_CATEGORIES.map((cat) => ({
        value: cat,
        label: cat,
        badge:
          cat === "Project-Based Questions"
            ? latestResume && latestResume.projects.length > 0
              ? `${latestResume.projects.length} Resume Project${
                  latestResume.projects.length > 1 ? "s" : ""
                }`
              : "Project Input"
            : undefined,
      })),
    [latestResume]
  );

  const difficultyOptions: CustomSelectOption[] = useMemo(
    () =>
      INTERVIEW_DIFFICULTIES.map((diff) => ({
        value: diff,
        label: diff,
        description:
          diff === "Beginner"
            ? "Core definitions, fundamentals, and clear syntax"
            : diff === "Intermediate"
              ? "Applied debugging, tradeoffs, and real project scenarios"
              : "System edge cases, internals, architecture, and scaling",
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

  const studentContextSummary = useMemo(() => {
    const parts = [
      `Student: ${student.fullName} (${student.academicLevel})`,
      student.majorOrTrack ? `Major/Track: ${student.majorOrTrack}` : "",
      student.targetGoal ? `Goal: ${student.targetGoal}` : "",
      (student.careerInterests ?? []).length > 0
        ? `Interests: ${(student.careerInterests ?? []).join(", ")}`
        : "",
      latestCareerRec?.recommendations[0]
        ? `Top Career Match: ${latestCareerRec.recommendations[0].title} (${latestCareerRec.recommendations[0].compatibilityScore}%)`
        : "",
    ].filter(Boolean);
    return parts.join(" | ");
  }, [student, latestCareerRec]);

  const handleGenerateAndStart = async () => {
    setProjectInputRequiredMsg(null);
    setGenerationNotice(null);

    if (
      category === "Project-Based Questions" &&
      resumeProjects.length === 0 &&
      !customProjectDescription.trim()
    ) {
      setProjectInputRequiredMsg(
        "No analyzed resume projects were found for this student. Please describe a project below so questions are grounded in your real work rather than invented."
      );
      return;
    }

    const desiredCount = Number(questionCount) || 4;
    const cleanRole = targetRole.trim() || "Software Engineer";
    const parsedTimer = Number(timerMinutes) > 0 ? Number(timerMinutes) : null;

    setGenerating(true);
    let questions: InterviewQuestionItem[] = [];
    let generationMode: InterviewGenerationMode = "curated_fallback";
    let modelUsed = "curated-question-bank";
    let notice: string | null = null;

    try {
      const apiRes = await generateInterviewQuestionsApi({
        category,
        difficulty,
        targetRole: cleanRole,
        count: desiredCount,
        studentContext: studentContextSummary,
        skills: resumeSkills,
        projects: resumeProjects.map((p) => ({
          name: p.name,
          description: p.summary,
          technologies: p.technologies,
        })),
        customProjectDescription: customProjectDescription.trim() || undefined,
      });
      questions = apiRes.questions;
      generationMode = "gemini";
      modelUsed = apiRes.modelUsed;
      notice = `Questions generated live via Gemini (${apiRes.modelUsed}).`;
    } catch (err) {
      const reason =
        err instanceof InterviewApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Gemini AI unavailable";

      const curated = selectCuratedQuestions({
        category,
        difficulty,
        targetRole: cleanRole,
        projects: resumeProjects,
        customProjectDescription: customProjectDescription.trim(),
        count: desiredCount,
      });

      if (curated.needsProjectInput || curated.questions.length === 0) {
        setProjectInputRequiredMsg(
          "Please describe at least one project you worked on before generating Project-Based Questions."
        );
        setGenerating(false);
        return;
      }

      questions = curated.questions;
      generationMode = "curated_fallback";
      modelUsed = "curated-question-bank";
      notice = `Curated fallback question bank used (${reason}).`;
    }

    try {
      const setTitle = `${category} · ${difficulty} (${cleanRole})`;
      const questionSetId = await createQuestionSet(student.id, {
        title: setTitle,
        targetRole: cleanRole,
        category,
        difficulty,
        generationMode,
        modelUsed,
        projectDescriptionUsed: customProjectDescription.trim(),
        questions,
      });

      const sessionId = await createPracticeSession(student.id, {
        questionSetId,
        title: setTitle,
        targetRole: cleanRole,
        category,
        difficulty,
        status: "in_progress",
        timerMinutes: parsedTimer,
        questions,
        attempts: [],
        evaluatedCount: 0,
        averageScore: null,
        startedAtMs: Date.now(),
        completedAtMs: null,
      });

      setGenerationNotice(notice);
      onSelectSessionId(sessionId);
      notifySuccess("Practice session started and saved.", "Interview Practice");
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not save practice session."
      );
    } finally {
      setGenerating(false);
    }
  };

  const buildMergedAttempts = (
    session: StudentInterviewPracticeSession,
    extraEval?: { questionId: string; evaluationId: string }
  ): PracticeQuestionAttempt[] => {
    const now = Date.now();
    const existingMap = new Map(session.attempts.map((a) => [a.questionId, a]));

    return session.questions
      .map((q) => {
        const answerText = (draftAnswers[q.id] ?? existingMap.get(q.id)?.answerText ?? "").trim();
        const markedForReview = Boolean(
          reviewFlags[q.id] ?? existingMap.get(q.id)?.markedForReview
        );
        const evaluationId =
          extraEval?.questionId === q.id
            ? extraEval.evaluationId
            : existingMap.get(q.id)?.evaluationId;

        if (!answerText && !markedForReview && !evaluationId) {
          return null;
        }
        const out: PracticeQuestionAttempt = {
          questionId: q.id,
          answerText,
          markedForReview,
          savedAtMs: now,
        };
        if (evaluationId) out.evaluationId = evaluationId;
        return out;
      })
      .filter((a): a is PracticeQuestionAttempt => a !== null);
  };

  const computeSessionEvalStats = (
    evalMap: Record<string, InterviewAnswerEvaluationPayload>,
    questions: InterviewQuestionItem[]
  ) => {
    const matching = questions
      .map((q) => evalMap[q.id])
      .filter((ev): ev is InterviewAnswerEvaluationPayload => Boolean(ev));
    const numeric = matching
      .map((e) => e.overallScore)
      .filter((s): s is number => typeof s === "number" && Number.isFinite(s));
    const evaluatedCount = matching.length;
    const averageScore =
      numeric.length > 0
        ? Math.round(numeric.reduce((a, b) => a + b, 0) / numeric.length)
        : null;
    return { evaluatedCount, averageScore };
  };

  const handleSaveCurrentAttempt = async (toggleReviewOnly = false) => {
    if (!activeSession) return;
    const currentQ = activeSession.questions[currentIdx];
    if (!currentQ) return;

    const nextReviewFlags = toggleReviewOnly
      ? { ...reviewFlags, [currentQ.id]: !reviewFlags[currentQ.id] }
      : reviewFlags;
    if (toggleReviewOnly) {
      setReviewFlags(nextReviewFlags);
    }

    setSavingAnswer(true);
    try {
      const now = Date.now();
      const existingMap = new Map(activeSession.attempts.map((a) => [a.questionId, a]));
      const attempts: PracticeQuestionAttempt[] = activeSession.questions
        .map((q) => {
          const answerText = (
            draftAnswers[q.id] ??
            existingMap.get(q.id)?.answerText ??
            ""
          ).trim();
          const markedForReview = Boolean(
            nextReviewFlags[q.id] ?? existingMap.get(q.id)?.markedForReview
          );
          const evaluationId = existingMap.get(q.id)?.evaluationId;
          if (!answerText && !markedForReview && !evaluationId) return null;
          const item: PracticeQuestionAttempt = {
            questionId: q.id,
            answerText,
            markedForReview,
            savedAtMs: now,
          };
          if (evaluationId) item.evaluationId = evaluationId;
          return item;
        })
        .filter((a): a is PracticeQuestionAttempt => a !== null);

      const { evaluatedCount, averageScore } = computeSessionEvalStats(
        evalByQuestionId,
        activeSession.questions
      );

      await updatePracticeSession(student.id, activeSession.id, {
        attempts,
        evaluatedCount,
        averageScore,
        status: activeSession.status,
        completedAtMs: activeSession.completedAtMs,
      });

      notifyInfo(
        toggleReviewOnly
          ? nextReviewFlags[currentQ.id]
            ? "Question marked for review."
            : "Review flag cleared."
          : "Answer draft saved to session."
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to save answer.");
    } finally {
      setSavingAnswer(false);
    }
  };

  const evaluateSingleQuestion = async (
    session: StudentInterviewPracticeSession,
    q: InterviewQuestionItem,
    answerText: string
  ): Promise<{ evaluation: InterviewAnswerEvaluationPayload; evaluationId: string }> => {
    let evaluation: InterviewAnswerEvaluationPayload;
    try {
      evaluation = await evaluateInterviewAnswerApi({
        questionText: q.question,
        category: q.category,
        difficulty: q.difficulty,
        targetRole: session.targetRole,
        studentAnswer: answerText,
        studentContext: studentContextSummary,
      });
    } catch (err) {
      const reason =
        err instanceof InterviewApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Gemini evaluation unavailable";

      if (fallbackEvalPref === "pending") {
        evaluation = {
          evaluationMode: "pending_evaluation",
          modelUsed: "pending-ai-evaluation",
          overallScore: null,
          dimensionScores: null,
          strengths: [],
          missingConcepts: [],
          improvements: [],
          suggestedStrongerAnswer: "",
          followUpQuestion: "",
          educationalNotice: `${INTERVIEW_EDUCATIONAL_DISCLAIMER} (Marked pending_evaluation because Gemini AI was unavailable.)`,
          fallbackReason: reason,
        };
      } else {
        evaluation = buildDeterministicRubricEvaluation({
          questionText: q.question,
          category: q.category,
          difficulty: q.difficulty,
          studentAnswer: answerText,
          fallbackReason: reason,
        });
      }
    }

    const evaluationId = await createEvaluation(student.id, {
      sessionId: session.id,
      sessionType: "practice",
      questionId: q.id,
      questionText: q.question,
      category: q.category,
      difficulty: q.difficulty,
      studentAnswer: answerText,
      evaluation,
    });

    return { evaluation, evaluationId };
  };

  const handleEvaluateCurrent = async () => {
    if (!activeSession) return;
    const currentQ = activeSession.questions[currentIdx];
    if (!currentQ) return;
    const answerText = (draftAnswers[currentQ.id] ?? "").trim();
    if (!answerText) {
      notifyWarning("Please write an answer before requesting evaluation.");
      return;
    }

    setEvaluatingCurrent(true);
    try {
      const { evaluation, evaluationId } = await evaluateSingleQuestion(
        activeSession,
        currentQ,
        answerText
      );
      const nextEvalMap = { ...evalByQuestionId, [currentQ.id]: evaluation };
      setEvalByQuestionId(nextEvalMap);

      const mergedAttempts = buildMergedAttempts(activeSession, {
        questionId: currentQ.id,
        evaluationId,
      });
      const { evaluatedCount, averageScore } = computeSessionEvalStats(
        nextEvalMap,
        activeSession.questions
      );

      await updatePracticeSession(student.id, activeSession.id, {
        attempts: mergedAttempts,
        evaluatedCount,
        averageScore,
        status: activeSession.status,
        completedAtMs: activeSession.completedAtMs,
      });

      if (evaluation.evaluationMode === "gemini") {
        notifySuccess("Answer evaluated by Gemini AI.", "Evaluation Saved");
      } else if (evaluation.evaluationMode === "pending_evaluation") {
        notifyInfo("Answer saved with status Pending Evaluation.");
      } else {
        notifyInfo("Evaluated via deterministic rubric fallback (Gemini unavailable).");
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to evaluate answer.");
    } finally {
      setEvaluatingCurrent(false);
    }
  };

  const handleFinishSession = async (confirmedWithUnanswered = false) => {
    if (!activeSession) return;
    const unansweredQuestions = activeSession.questions.filter(
      (q) => !(draftAnswers[q.id] ?? "").trim()
    );

    if (unansweredQuestions.length > 0 && !confirmedWithUnanswered) {
      setShowUnansweredConfirm(true);
      return;
    }

    setShowUnansweredConfirm(false);
    setFinishingSession(true);

    try {
      const nextEvalMap = { ...evalByQuestionId };
      const extraEvalIds = new Map<string, string>();

      for (const q of activeSession.questions) {
        const answerText = (draftAnswers[q.id] ?? "").trim();
        if (answerText && !nextEvalMap[q.id]) {
          const res = await evaluateSingleQuestion(activeSession, q, answerText);
          nextEvalMap[q.id] = res.evaluation;
          extraEvalIds.set(q.id, res.evaluationId);
        }
      }

      setEvalByQuestionId(nextEvalMap);
      const now = Date.now();
      const existingMap = new Map(activeSession.attempts.map((a) => [a.questionId, a]));

      const finalAttempts: PracticeQuestionAttempt[] = activeSession.questions
        .map((q) => {
          const answerText = (
            draftAnswers[q.id] ??
            existingMap.get(q.id)?.answerText ??
            ""
          ).trim();
          const markedForReview = Boolean(
            reviewFlags[q.id] ?? existingMap.get(q.id)?.markedForReview
          );
          const evaluationId =
            extraEvalIds.get(q.id) ?? existingMap.get(q.id)?.evaluationId;
          if (!answerText && !markedForReview && !evaluationId) return null;
          const att: PracticeQuestionAttempt = {
            questionId: q.id,
            answerText,
            markedForReview,
            savedAtMs: now,
          };
          if (evaluationId) att.evaluationId = evaluationId;
          return att;
        })
        .filter((a): a is PracticeQuestionAttempt => a !== null);

      const { evaluatedCount, averageScore } = computeSessionEvalStats(
        nextEvalMap,
        activeSession.questions
      );

      await updatePracticeSession(student.id, activeSession.id, {
        attempts: finalAttempts,
        evaluatedCount,
        averageScore,
        status: "completed",
        completedAtMs: now,
      });

      notifySuccess("Practice session completed and saved.", "Session Completed");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to complete practice session.");
    } finally {
      setFinishingSession(false);
    }
  };

  const formatTimer = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const currentQuestion = activeSession?.questions[currentIdx] ?? null;
  const currentEval = currentQuestion ? evalByQuestionId[currentQuestion.id] ?? null : null;
  const unansweredCount = activeSession
    ? activeSession.questions.filter((q) => !(draftAnswers[q.id] ?? "").trim()).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Generator Card */}
      <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
              Personalized Question Generator
            </p>
            <h3 className="font-display text-lg font-semibold text-[#F4F4F6] mt-0.5">
              Configure Practice Session for {student.fullName}
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-1">
              Grounded in {resumeSkills.length} verified skill(s) and{" "}
              {resumeProjects.length} analyzed resume project(s). Answer keys are never shown
              before submission.
            </p>
          </div>
          {aiConfigured === false && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[11px] text-[#E5C158]">
              <AlertTriangle className="w-3.5 h-3.5" />
              Gemini key offline · Curated & Rubric Fallback active
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">Interview Category</label>
            <CustomSelect
              ariaLabel="Interview category"
              value={category}
              options={categoryOptions}
              onChange={(val) => {
                setCategory(val as InterviewCategory);
                setProjectInputRequiredMsg(null);
              }}
              searchable
              searchPlaceholder="Search 15 categories..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">Difficulty Level</label>
            <CustomSelect
              ariaLabel="Difficulty level"
              value={difficulty}
              options={difficultyOptions}
              onChange={(val) => setDifficulty(val as InterviewDifficulty)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">Question Count</label>
            <CustomSelect
              ariaLabel="Question count"
              value={questionCount}
              options={QUESTION_COUNT_OPTIONS}
              onChange={setQuestionCount}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">Optional Timer</label>
            <CustomSelect
              ariaLabel="Optional practice timer"
              value={timerMinutes}
              options={TIMER_OPTIONS}
              onChange={setTimerMinutes}
              leadingIcon={Clock}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">Target Career Role</label>
            <div className="relative flex items-center">
              <Target className="w-4 h-4 text-[#D4AF37] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., Full Stack Developer, Data Analyst"
                maxLength={120}
                className="w-full rounded-lg bg-[#0E0E12] border border-white/[0.11] pl-9 pr-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#E4E4E7]">
              If Gemini AI is Unavailable
            </label>
            <CustomSelect
              ariaLabel="Evaluation fallback preference"
              value={fallbackEvalPref}
              options={EVAL_FALLBACK_OPTIONS}
              onChange={(val) => setFallbackEvalPref(val as "rubric" | "pending")}
            />
          </div>
        </div>

        {/* Project-Based Practice Grounding Block */}
        {category === "Project-Based Questions" && (
          <div className="rounded-lg bg-[#0E0E12] border border-[#7C3AED]/35 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F4F6]">
              <FolderGit2 className="w-4 h-4 text-[#A78BFA]" />
              Project-Based Grounding
            </div>
            {resumeProjects.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-[#A1A1AA]">
                  Using {resumeProjects.length} real project(s) from the student&apos;s analyzed
                  resume:
                </p>
                <div className="flex flex-wrap gap-2">
                  {resumeProjects.slice(0, 4).map((p, i) => (
                    <span
                      key={`${p.name}-${i}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#15151C] border border-white/[0.08] text-xs text-[#E4E4E7]"
                    >
                      <span className="font-medium text-[#F4F4F6]">{p.name}</span>
                      {p.technologies.length > 0 && (
                        <span className="text-[#71717A]">
                          ({p.technologies.slice(0, 3).join(", ")})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-[#E5C158]">
                  No analyzed resume projects are stored for {student.fullName}. Describe a real
                  project you built below (tech stack, goal, and your role) so questions are
                  grounded truthfully.
                </p>
                <textarea
                  rows={3}
                  value={customProjectDescription}
                  onChange={(e) => {
                    setCustomProjectDescription(e.target.value);
                    setProjectInputRequiredMsg(null);
                  }}
                  placeholder="Describe a project you built: e.g., Built a task tracker web app using React, Node.js, and PostgreSQL with JWT authentication..."
                  maxLength={1000}
                  className="w-full rounded-lg bg-[#15151C] border border-white/[0.11] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            )}
            {projectInputRequiredMsg && (
              <p className="text-xs text-red-400">{projectInputRequiredMsg}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {generationNotice ? (
            <p className="text-xs text-[#A78BFA]">{generationNotice}</p>
          ) : (
            <p className="text-xs text-[#71717A]">
              Questions are saved to your student&apos;s Firestore workspace for review anytime.
            </p>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateAndStart}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? "Generating Practice Set..." : "Generate & Start Practice"}
          </button>
        </div>
      </section>

      {/* Saved / Resumable Practice Sessions Selector */}
      {practiceSessions.length > 0 && (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Play className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-medium text-[#E4E4E7]">
              Practice Sessions ({practiceSessions.length})
            </span>
          </div>
          <div className="w-full sm:w-96">
            <CustomSelect
              ariaLabel="Select practice session"
              value={activeSessionId ?? ""}
              placeholder="Select a saved practice session..."
              options={practiceSessions.map((s) => ({
                value: s.id,
                label: s.title,
                badge: s.status === "completed" ? "Completed" : "In Progress",
                description: `${s.answeredCount}/${s.totalQuestions} answered${
                  s.averageScore !== null ? ` · Avg ${s.averageScore}/100` : ""
                }`,
              }))}
              onChange={(id) => onSelectSessionId(id || null)}
              size="sm"
            />
          </div>
        </section>
      )}

      {/* Interactive Question-by-Question Practice Runner */}
      {activeSession && currentQuestion ? (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-5">
          {/* Header + Timer + Question Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-[11px] font-medium text-[#C4B5FD]">
                  {currentQuestion.category}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#D4AF37]/12 border border-[#D4AF37]/30 text-[11px] font-medium text-[#E5C158]">
                  {currentQuestion.difficulty}
                </span>
                <span className="text-[11px] text-[#71717A]">
                  {currentQuestion.source === "ai_generated"
                    ? "Gemini AI"
                    : currentQuestion.source === "resume_project"
                      ? "Project-Grounded"
                      : "Curated Bank"}
                </span>
              </div>
              <h4 className="font-display text-base font-semibold text-[#F4F4F6] mt-1.5">
                Question {currentIdx + 1} of {activeSession.questions.length} ·{" "}
                {currentQuestion.focusTopic}
              </h4>
            </div>

            <div className="flex items-center gap-3">
              {secondsLeft !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold ${
                    secondsLeft <= 60
                      ? "bg-red-500/10 border-red-500/40 text-red-300"
                      : "bg-[#0E0E12] border-white/[0.1] text-[#E5C158]"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {secondsLeft > 0 ? formatTimer(secondsLeft) : "Time Elapsed"}
                </div>
              )}
              <span
                className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                  activeSession.status === "completed"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-white/[0.05] text-[#A1A1AA] border border-white/[0.08]"
                }`}
              >
                {activeSession.status === "completed" ? "Completed" : "In Progress"}
              </span>
            </div>
          </div>

          {/* Question Status Stepper */}
          <div className="flex flex-wrap items-center gap-2">
            {activeSession.questions.map((q, idx) => {
              const hasAns = Boolean((draftAnswers[q.id] ?? "").trim());
              const isRev = Boolean(reviewFlags[q.id]);
              const isEval = Boolean(evalByQuestionId[q.id]);
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-[#7C3AED] border-[#7C3AED] text-white"
                      : isEval
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : hasAns
                          ? "bg-white/[0.06] border-white/[0.15] text-[#F4F4F6]"
                          : "bg-[#0E0E12] border-white/[0.08] text-[#71717A]"
                  }`}
                >
                  <span>Q{idx + 1}</span>
                  {isRev && <Flag className="w-3 h-3 text-[#D4AF37]" />}
                  {isEval && <CheckCircle2 className="w-3 h-3" />}
                </button>
              );
            })}
          </div>

          {/* Question Card */}
          <div className="rounded-lg bg-[#0E0E12] border border-white/[0.08] p-4 space-y-2">
            <p className="text-base text-[#F4F4F6] leading-relaxed font-medium">
              {currentQuestion.question}
            </p>
            <p className="text-xs text-[#71717A]">
              {currentQuestion.groundingNote}
              {currentQuestion.projectReference
                ? ` · Project: ${currentQuestion.projectReference}`
                : ""}
            </p>
          </div>

          {/* Text-based Answer Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#E4E4E7]">
                Your Written Response
              </label>
              <span className="text-[11px] text-[#71717A]">
                {(draftAnswers[currentQuestion.id] ?? "").trim().split(/\s+/).filter(Boolean).length}{" "}
                words
              </span>
            </div>
            <textarea
              rows={6}
              value={draftAnswers[currentQuestion.id] ?? ""}
              onChange={(e) =>
                setDraftAnswers((prev) => ({
                  ...prev,
                  [currentQuestion.id]: e.target.value,
                }))
              }
              disabled={activeSession.status === "completed"}
              placeholder="Write a clear, structured explanation. For technical questions include definitions, tradeoffs, and examples; for behavioral questions use Situation, Task, Action, and Result..."
              maxLength={5000}
              className="w-full rounded-lg bg-[#0E0E12] border border-white/[0.11] px-3.5 py-3 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED] disabled:opacity-75"
            />
          </div>

          {/* Unanswered Warning Banner before Final Finish */}
          {showUnansweredConfirm && (
            <div className="rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/35 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                <div className="text-xs text-[#E4E4E7] space-y-1">
                  <p className="font-semibold text-[#E5C158]">
                    {unansweredCount} question{unansweredCount > 1 ? "s are" : " is"} still
                    unanswered
                  </p>
                  <p className="text-[#A1A1AA]">
                    Unanswered question(s):{" "}
                    {activeSession.questions
                      .map((q, idx) => (!(draftAnswers[q.id] ?? "").trim() ? `Q${idx + 1}` : null))
                      .filter(Boolean)
                      .join(", ")}
                    . Only answered questions will be evaluated.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFinishSession(true)}
                  disabled={finishingSession}
                  className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0E0E12] text-xs font-semibold cursor-pointer"
                >
                  Confirm & Finish Session
                </button>
                <button
                  type="button"
                  onClick={() => setShowUnansweredConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs text-[#E4E4E7] cursor-pointer"
                >
                  Continue Answering
                </button>
              </div>
            </div>
          )}

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] hover:border-white/[0.2] disabled:opacity-40 text-xs font-medium text-[#E4E4E7] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={currentIdx >= activeSession.questions.length - 1}
                onClick={() =>
                  setCurrentIdx((i) => Math.min(activeSession.questions.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] hover:border-white/[0.2] disabled:opacity-40 text-xs font-medium text-[#E4E4E7] cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={savingAnswer || activeSession.status === "completed"}
                onClick={() => handleSaveCurrentAttempt(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] disabled:opacity-40 text-xs font-medium text-[#F4F4F6] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#A78BFA]" />
                {savingAnswer ? "Saving..." : "Save Answer"}
              </button>
              <button
                type="button"
                disabled={savingAnswer || activeSession.status === "completed"}
                onClick={() => handleSaveCurrentAttempt(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-40 ${
                  reviewFlags[currentQuestion.id]
                    ? "bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#E5C158]"
                    : "bg-[#0E0E12] border-white/[0.1] text-[#A1A1AA]"
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                {reviewFlags[currentQuestion.id] ? "Marked for Review" : "Mark for Review"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={evaluatingCurrent || !(draftAnswers[currentQuestion.id] ?? "").trim()}
                onClick={handleEvaluateCurrent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED]/20 border border-[#7C3AED]/45 hover:bg-[#7C3AED]/30 disabled:opacity-40 text-xs font-semibold text-[#C4B5FD] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {evaluatingCurrent ? "Evaluating..." : "Evaluate Answer"}
              </button>

              {activeSession.status !== "completed" && (
                <button
                  type="button"
                  disabled={finishingSession}
                  onClick={() => handleFinishSession(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {finishingSession ? "Finishing & Evaluating..." : "Finish Session"}
                </button>
              )}
            </div>
          </div>

          {/* Evaluation Feedback Display for Current Question */}
          {currentEval && (
            <div className="rounded-xl bg-[#0E0E12] border border-white/[0.1] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#D4AF37] font-semibold">
                    {currentEval.evaluationMode === "gemini"
                      ? `Gemini AI Evaluation (${currentEval.modelUsed})`
                      : currentEval.evaluationMode === "pending_evaluation"
                        ? "Pending Evaluation"
                        : "Deterministic Rubric Fallback Evaluation"}
                  </span>
                  <h5 className="font-display text-base font-semibold text-[#F4F4F6] mt-0.5">
                    Answer Feedback & Rubric Breakdown
                  </h5>
                </div>
                {currentEval.overallScore !== null ? (
                  <div className="px-3 py-1.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/35 text-sm font-bold text-[#F4F4F6]">
                    Score: {currentEval.overallScore}/100
                  </div>
                ) : (
                  <div className="px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs font-medium text-[#A1A1AA]">
                    Pending Score
                  </div>
                )}
              </div>

              {currentEval.dimensionScores && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    ["Technical", currentEval.dimensionScores.technicalCorrectness],
                    ["Conceptual", currentEval.dimensionScores.conceptualUnderstanding],
                    ["Clarity", currentEval.dimensionScores.clarity],
                    ["Completeness", currentEval.dimensionScores.completeness],
                    ["Practical", currentEval.dimensionScores.practicalApplication],
                    ["Communication", currentEval.dimensionScores.communicationQuality],
                  ].map(([label, score]) => (
                    <div
                      key={String(label)}
                      className="rounded-lg bg-[#15151C] border border-white/[0.07] p-2.5"
                    >
                      <p className="text-[11px] text-[#71717A]">{label}</p>
                      <p className="text-sm font-semibold text-[#F4F4F6] mt-0.5">{score}/100</p>
                    </div>
                  ))}
                </div>
              )}

              {currentEval.evaluationMode !== "pending_evaluation" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-semibold text-emerald-400">Strengths</p>
                    <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                      {currentEval.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-[#E5C158]">Missing Concepts</p>
                    <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                      {currentEval.missingConcepts.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-[#A78BFA]">Specific Improvements</p>
                    <ul className="space-y-1 text-[#D4D4D8] list-disc list-inside">
                      {currentEval.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {currentEval.suggestedStrongerAnswer && (
                <div className="rounded-lg bg-[#15151C] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-xs font-semibold text-[#F4F4F6]">
                    Suggested Stronger Answer Framework
                  </p>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    {currentEval.suggestedStrongerAnswer}
                  </p>
                </div>
              )}

              {currentEval.followUpQuestion && (
                <div className="rounded-lg bg-[#7C3AED]/10 border border-[#7C3AED]/25 p-3.5 space-y-1">
                  <p className="text-xs font-semibold text-[#C4B5FD]">
                    Follow-Up Question to Practice Next
                  </p>
                  <p className="text-xs text-[#E4E4E7]">{currentEval.followUpQuestion}</p>
                </div>
              )}

              <p className="text-[11px] text-[#71717A] italic">
                {currentEval.educationalNotice}
              </p>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl bg-[#15151C] border border-white/[0.08] p-8 text-center space-y-2">
          <p className="font-display text-base font-medium text-[#F4F4F6]">
            No active practice session selected
          </p>
          <p className="text-xs text-[#71717A] max-w-md mx-auto">
            Configure a category and difficulty above to generate a new practice set, or pick a
            saved practice session to continue answering.
          </p>
        </section>
      )}
    </div>
  );
}

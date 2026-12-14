import {
  AlertTriangle,
  ArrowUpRight,
  BookmarkCheck,
  Briefcase,
  CheckCircle2,
  Eye,
  FileSearch,
  Info,
  Layers,
  LineChart as LineChartIcon,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CareerDetailModal } from "../components/career/CareerDetailModal";
import { CustomSelect } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useCareerRecommendations } from "../contexts/CareerRecommendationsContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import { CAREER_INTEREST_OPTIONS, CAREER_PROFILES } from "../data/careerProfiles";
import { explainCareerRecommendations } from "../lib/api";
import {
  CAREER_BASE_WEIGHTS,
  evaluateCareerCompatibility,
  MATCHING_METHODOLOGY_DESCRIPTION,
} from "../lib/careerMatcher";
import type {
  CareerAiExplanationPayload,
  CareerMatchLevel,
  CareerRecommendationItem,
  StudentCareerRecommendation,
} from "../types/domain";

function formatTimestamp(ms: number | undefined): string {
  if (!ms) return "Just saved";
  return new Date(ms).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getMatchLevelColor(level: CareerMatchLevel): string {
  if (level === "Strong Match") return "text-emerald-300";
  if (level === "Moderate Match") return "text-[#E5C158]";
  return "text-[#A78BFA]";
}

function getBarColor(level: CareerMatchLevel): string {
  if (level === "Strong Match") return "#10B981";
  if (level === "Moderate Match") return "#D4AF37";
  return "#7C3AED";
}

export function CareerRecommendationsPage() {
  const navigate = useNavigate();
  const {
    students,
    selectedStudentId,
    selectedStudent,
    setSelectedStudentId,
    updateCareerInterests,
    loading: studentsLoading,
    error: studentsError,
    retryLoad: retryStudents,
  } = useStudents();

  const {
    getAnalysesForStudent,
    loading: resumesLoading,
    error: resumesError,
    retryLoad: retryResumes,
  } = useResumeAnalyses();

  const {
    getAssessmentsForStudent,
    loading: assessmentsLoading,
    error: assessmentsError,
    retryLoad: retryAssessments,
  } = useAssessments();

  const {
    getRecommendationsForStudent,
    loading: recsLoading,
    error: recsError,
    saveRecommendation,
    attachAiExplanation,
    deleteRecommendation,
    retryLoad: retryRecs,
  } = useCareerRecommendations();

  const { notifySuccess, notifyInfo, notifyWarning, notifyError } = useNotifications();

  // Interest Editor State synced with selectedStudent
  const [interestDraft, setInterestDraft] = useState<string[]>([]);
  const [customInterestInput, setCustomInterestInput] = useState("");
  const [savingInterests, setSavingInterests] = useState(false);

  // Snapshot / Live inspection & filters
  const [inspectedSnapshotId, setInspectedSnapshotId] = useState<string | null>(null);
  const [liveAiExplanation, setLiveAiExplanation] =
    useState<CareerAiExplanationPayload | null>(null);
  const [generatingSnapshot, setGeneratingSnapshot] = useState(false);
  const [explainingWithAi, setExplainingWithAi] = useState(false);
  const [aiExplainError, setAiExplainError] = useState<string | null>(null);

  const [matchFilter, setMatchFilter] = useState<"All" | CareerMatchLevel>("All");
  const [showMethodology, setShowMethodology] = useState(false);
  const [detailCareerId, setDetailCareerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setInterestDraft(selectedStudent?.careerInterests ?? []);
    setCustomInterestInput("");
    setInspectedSnapshotId(null);
    setLiveAiExplanation(null);
    setAiExplainError(null);
    setConfirmDeleteId(null);
  }, [selectedStudent?.id, selectedStudent?.careerInterests]);

  const studentResumes = useMemo(
    () => getAnalysesForStudent(selectedStudentId),
    [getAnalysesForStudent, selectedStudentId]
  );
  const latestResume = studentResumes[0] ?? null;

  const studentAssessments = useMemo(
    () => getAssessmentsForStudent(selectedStudentId),
    [getAssessmentsForStudent, selectedStudentId]
  );
  const latestAssessment = studentAssessments[0] ?? null;

  const savedHistory = useMemo(
    () => getRecommendationsForStudent(selectedStudentId),
    [getRecommendationsForStudent, selectedStudentId]
  );

  // Live deterministic evaluation reflecting current student + latest resume + latest assessment + interests
  const liveEvaluation = useMemo(() => {
    if (!selectedStudent) return null;
    return evaluateCareerCompatibility({
      student: selectedStudent,
      latestResume,
      latestAssessment,
    });
  }, [selectedStudent, latestResume, latestAssessment]);

  const inspectedSnapshot: StudentCareerRecommendation | null = useMemo(() => {
    if (!inspectedSnapshotId) return null;
    return savedHistory.find((item) => item.id === inspectedSnapshotId) ?? null;
  }, [inspectedSnapshotId, savedHistory]);

  // Active display dataset: either a selected historical snapshot or live deterministic evaluation
  const activeView = useMemo(() => {
    if (inspectedSnapshot) {
      return {
        isHistorical: true,
        snapshotId: inspectedSnapshot.id,
        createdAtMillis: inspectedSnapshot.createdAt?.toMillis?.(),
        insufficientData: false,
        sourceSummary: inspectedSnapshot.sourceSummary,
        studentInterests: inspectedSnapshot.studentInterests,
        availableComponents: inspectedSnapshot.availableComponents,
        activeWeights: inspectedSnapshot.activeWeights,
        methodologyNote: inspectedSnapshot.methodologyNote,
        recommendations: inspectedSnapshot.recommendations,
        aiExplanation: inspectedSnapshot.aiExplanation ?? null,
      };
    }
    if (!liveEvaluation) return null;
    return {
      isHistorical: false,
      snapshotId: null,
      createdAtMillis: undefined,
      insufficientData: liveEvaluation.insufficientData,
      sourceSummary: liveEvaluation.sourceSummary,
      studentInterests: liveEvaluation.studentInterests,
      availableComponents: liveEvaluation.availableComponents,
      activeWeights: liveEvaluation.activeWeights,
      methodologyNote: liveEvaluation.methodologyNote,
      recommendations: liveEvaluation.recommendations,
      aiExplanation: liveAiExplanation,
    };
  }, [inspectedSnapshot, liveEvaluation, liveAiExplanation]);

  const topThree = useMemo(
    () => (activeView?.recommendations ?? []).slice(0, 3),
    [activeView]
  );

  const filteredAllRecommendations = useMemo(() => {
    const items = activeView?.recommendations ?? [];
    if (matchFilter === "All") return items;
    return items.filter((item) => item.matchLevel === matchFilter);
  }, [activeView, matchFilter]);

  const chartData = useMemo(
    () =>
      (activeView?.recommendations ?? []).map((item) => ({
        careerId: item.careerId,
        title: item.title,
        shortTitle:
          item.title.length > 20 ? `${item.title.slice(0, 18)}…` : item.title,
        score: item.compatibilityScore,
        matchLevel: item.matchLevel,
        matchedCount:
          item.matchedRequiredSkills.length + item.matchedOptionalSkills.length,
        missingCount: item.missingSkills.length,
        fill: getBarColor(item.matchLevel),
      })),
    [activeView]
  );

  const detailRecommendation: CareerRecommendationItem | null = useMemo(() => {
    if (!detailCareerId || !activeView) return null;
    return (
      activeView.recommendations.find((r) => r.careerId === detailCareerId) ?? null
    );
  }, [detailCareerId, activeView]);

  const detailCareerProfile = useMemo(() => {
    if (!detailCareerId) return null;
    return CAREER_PROFILES.find((p) => p.id === detailCareerId) ?? null;
  }, [detailCareerId]);

  const interestsChanged = useMemo(() => {
    const saved = (selectedStudent?.careerInterests ?? [])
      .map((x) => x.toLowerCase())
      .sort()
      .join("|");
    const draft = interestDraft
      .map((x) => x.toLowerCase())
      .sort()
      .join("|");
    return saved !== draft;
  }, [selectedStudent?.careerInterests, interestDraft]);

  const toggleInterest = (interest: string) => {
    setInterestDraft((prev) => {
      const exists = prev.some((i) => i.toLowerCase() === interest.toLowerCase());
      if (exists) {
        return prev.filter((i) => i.toLowerCase() !== interest.toLowerCase());
      }
      if (prev.length >= 12) {
        notifyWarning("Maximum of 12 career interests per student.", "Limit Reached");
        return prev;
      }
      return [...prev, interest];
    });
  };

  const handleAddCustomInterest = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customInterestInput.trim().slice(0, 60);
    if (!cleaned) return;
    if (interestDraft.some((i) => i.toLowerCase() === cleaned.toLowerCase())) {
      notifyInfo(`"${cleaned}" is already in the selected interests.`, "Duplicate");
      setCustomInterestInput("");
      return;
    }
    if (interestDraft.length >= 12) {
      notifyWarning("Maximum of 12 career interests per student.", "Limit Reached");
      return;
    }
    setInterestDraft((prev) => [...prev, cleaned]);
    setCustomInterestInput("");
  };

  const handleSaveInterests = async () => {
    if (!selectedStudent) return;
    if (selectedStudent.status === "archived") {
      notifyWarning(
        "Restore this archived student in Student Management before updating career interests.",
        "Archived Student"
      );
      return;
    }
    setSavingInterests(true);
    try {
      await updateCareerInterests(selectedStudent.id, interestDraft);
      setInspectedSnapshotId(null);
      setLiveAiExplanation(null);
      notifySuccess(
        `Saved ${interestDraft.length} career interest${
          interestDraft.length === 1 ? "" : "s"
        } for ${selectedStudent.fullName}.`,
        "Interests Updated"
      );
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Failed to save career interests.",
        "Save Failed"
      );
    } finally {
      setSavingInterests(false);
    }
  };

  const buildGeminiPayload = (evalSource: NonNullable<typeof activeView>) => {
    if (!selectedStudent) return null;
    return {
      student: {
        fullName: selectedStudent.fullName,
        academicLevel: selectedStudent.academicLevel,
        majorOrTrack: selectedStudent.majorOrTrack,
        targetGoal: selectedStudent.targetGoal,
        careerInterests: evalSource.studentInterests,
      },
      sourceSummary: {
        hasResume: evalSource.sourceSummary.hasResume,
        resumeFileName: evalSource.sourceSummary.resumeFileName,
        technicalSkills: (latestResume?.technicalSkills ?? []).map((s) => s.name),
        softSkills: (latestResume?.softSkills ?? []).map((s) => s.name),
        hasAssessment: evalSource.sourceSummary.hasAssessment,
        academicApi: evalSource.sourceSummary.academicApi,
      },
      methodologyNote: evalSource.methodologyNote,
      topMatches: evalSource.recommendations.slice(0, 3).map((r) => ({
        title: r.title,
        compatibilityScore: r.compatibilityScore,
        matchLevel: r.matchLevel,
        matchedRequiredSkills: r.matchedRequiredSkills,
        matchedOptionalSkills: r.matchedOptionalSkills,
        missingSkills: r.missingSkills,
        academicAlignmentSummary: r.academicAlignmentSummary,
        softSkillAlignmentSummary: r.softSkillAlignmentSummary,
        interestAlignmentSummary: r.interestAlignmentSummary,
      })),
    };
  };

  const handleSaveSnapshot = async (includeGemini: boolean) => {
    if (!selectedStudent || !liveEvaluation) return;
    if (liveEvaluation.insufficientData) {
      notifyWarning(
        "Add a resume, academic track, performance assessment, or career interests first.",
        "Insufficient Data"
      );
      return;
    }

    setGeneratingSnapshot(true);
    setAiExplainError(null);
    let explanation: CareerAiExplanationPayload | undefined =
      liveAiExplanation ?? undefined;

    if (includeGemini && !explanation) {
      try {
        const reqPayload = buildGeminiPayload({
          isHistorical: false,
          snapshotId: null,
          createdAtMillis: undefined,
          insufficientData: false,
          sourceSummary: liveEvaluation.sourceSummary,
          studentInterests: liveEvaluation.studentInterests,
          availableComponents: liveEvaluation.availableComponents,
          activeWeights: liveEvaluation.activeWeights,
          methodologyNote: liveEvaluation.methodologyNote,
          recommendations: liveEvaluation.recommendations,
          aiExplanation: null,
        });
        if (reqPayload) {
          explanation = await explainCareerRecommendations(reqPayload);
          setLiveAiExplanation(explanation);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gemini explanation unavailable right now.";
        setAiExplainError(msg);
        notifyWarning(
          `Saved deterministic scores without AI narrative (${msg}).`,
          "Gemini Unavailable"
        );
      }
    }

    try {
      const top = liveEvaluation.recommendations[0];
      const newId = await saveRecommendation(selectedStudent.id, {
        sourceSummary: liveEvaluation.sourceSummary,
        studentInterests: liveEvaluation.studentInterests,
        activeWeights: liveEvaluation.activeWeights,
        availableComponents: liveEvaluation.availableComponents,
        methodologyNote: liveEvaluation.methodologyNote,
        topCareerId: top?.careerId ?? "unknown",
        recommendations: liveEvaluation.recommendations,
        aiExplanation: explanation,
      });
      setInspectedSnapshotId(newId);
      notifySuccess(
        `Saved career recommendation snapshot (${top?.title ?? "Evaluated"} · ${
          top?.compatibilityScore ?? 0
        }%) for ${selectedStudent.fullName}.`,
        "Recommendation Saved"
      );
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not save recommendation snapshot.",
        "Save Failed"
      );
    } finally {
      setGeneratingSnapshot(false);
    }
  };

  const handleExplainCurrentView = async () => {
    if (!selectedStudent || !activeView || activeView.insufficientData) return;
    const reqPayload = buildGeminiPayload(activeView);
    if (!reqPayload) return;

    setExplainingWithAi(true);
    setAiExplainError(null);
    try {
      const explanation = await explainCareerRecommendations(reqPayload);
      if (activeView.isHistorical && activeView.snapshotId) {
        await attachAiExplanation(
          selectedStudent.id,
          activeView.snapshotId,
          explanation
        );
      } else {
        setLiveAiExplanation(explanation);
      }
      notifyInfo(
        "Generated grounded Gemini explanation and path comparison.",
        "AI Explanation Ready"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to generate Gemini explanation.";
      setAiExplainError(msg);
      notifyError(msg, "Gemini Error");
    } finally {
      setExplainingWithAi(false);
    }
  };

  const handleDeleteSnapshot = async (item: StudentCareerRecommendation) => {
    try {
      await deleteRecommendation(item.studentId, item.id);
      if (inspectedSnapshotId === item.id) {
        setInspectedSnapshotId(null);
      }
      setConfirmDeleteId(null);
      notifySuccess("Deleted saved career recommendation snapshot.", "Snapshot Deleted");
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not delete recommendation snapshot.",
        "Delete Failed"
      );
    }
  };

  const loading =
    studentsLoading || resumesLoading || assessmentsLoading || recsLoading;
  const loadError = studentsError || resumesError || assessmentsError || recsError;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      <SectionHeader
        kicker="Pathway Intelligence"
        title="Career Recommendations"
        description="Deterministic Career Compatibility scoring combining extracted resume skills, academic performance, and career interests, paired with optional grounded Gemini explanations."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowMethodology((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Info className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Scoring Formula</span>
            </button>

            {selectedStudent && liveEvaluation && !liveEvaluation.insufficientData && (
              <button
                type="button"
                disabled={generatingSnapshot}
                onClick={() => void handleSaveSnapshot(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>
                  {generatingSnapshot ? "Generating & Saving..." : "Save Recommendation Snapshot"}
                </span>
              </button>
            )}
          </div>
        }
      />

      {/* Transparent Formula Drawer */}
      {showMethodology && (
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-3">
            <h2 className="text-sm font-semibold text-[#F4F4F6]">
              Career Compatibility Score Methodology
            </h2>
            <span className="text-xs font-mono-tabular text-[#D4AF37]">
              Base Weights: {CAREER_BASE_WEIGHTS.technical}% / {CAREER_BASE_WEIGHTS.academic}% /{" "}
              {CAREER_BASE_WEIGHTS.soft}% / {CAREER_BASE_WEIGHTS.interest}%
            </span>
          </div>
          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            {MATCHING_METHODOLOGY_DESCRIPTION}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
            <div className="bg-[#0E0E12] border border-white/[0.06] rounded-lg px-3.5 py-2.5">
              <span className="text-emerald-300 font-semibold">Strong Match: 70–100%</span>
              <p className="text-[#71717A] mt-0.5">
                Solid alignment across required skills and available profile signals.
              </p>
            </div>
            <div className="bg-[#0E0E12] border border-white/[0.06] rounded-lg px-3.5 py-2.5">
              <span className="text-[#E5C158] font-semibold">Moderate Match: 45–69%</span>
              <p className="text-[#71717A] mt-0.5">
                Promising foundation with a focused set of missing core skills.
              </p>
            </div>
            <div className="bg-[#0E0E12] border border-white/[0.06] rounded-lg px-3.5 py-2.5">
              <span className="text-[#A78BFA] font-semibold">Emerging Match: 0–44%</span>
              <p className="text-[#71717A] mt-0.5">
                Early exploratory fit requiring substantial foundational skill building.
              </p>
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <LoadingState rows={4} label="Syncing student resume, assessment, and career data..." />
      ) : loadError ? (
        <ErrorState
          title="Could not load career workspace"
          message={loadError}
          onRetry={() => {
            retryStudents();
            retryResumes();
            retryAssessments();
            retryRecs();
          }}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student profiles found"
          description="Create a student profile in Student Management first to compute personalized Career Compatibility Scores."
          actionLabel="Go to Student Management"
          onAction={() => {
            navigate("/students");
          }}
        />
      ) : (
        <div className="space-y-8">
          {/* Student Selector Bar */}
          <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#A1A1AA]">Active Student Profile</p>
              <p className="text-base font-semibold text-[#F4F4F6] truncate">
                {selectedStudent?.fullName ?? "Select a student"}
                {selectedStudent ? (
                  <span className="text-xs font-normal text-[#A1A1AA]">
                    {" "}
                    · {selectedStudent.academicLevel}
                    {selectedStudent.majorOrTrack ? ` · ${selectedStudent.majorOrTrack}` : ""}
                  </span>
                ) : null}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <label
                  id="career-student-select-label"
                  htmlFor="career-student-select"
                  className="text-xs text-[#A1A1AA] whitespace-nowrap shrink-0"
                >
                  Switch Student:
                </label>
                <CustomSelect
                  id="career-student-select"
                  labelledBy="career-student-select-label"
                  value={selectedStudentId ?? ""}
                  options={students.map((s) => ({
                    value: s.id,
                    label: s.fullName,
                    description: `${s.academicLevel}${s.majorOrTrack ? ` · ${s.majorOrTrack}` : ""}`,
                    badge: s.status === "archived" ? "Archived" : undefined,
                    keywords: [s.academicLevel, s.majorOrTrack ?? "", s.targetGoal ?? ""],
                  }))}
                  searchable={students.length >= 6}
                  searchPlaceholder="Search students..."
                  size="sm"
                  align="right"
                  leadingIcon={Users}
                  className="w-full sm:w-[230px]"
                  panelClassName="sm:w-[290px]"
                  onChange={(nextValue) => {
                    const nextId = nextValue || null;
                    setSelectedStudentId(nextId);
                    const nextStudent = students.find((s) => s.id === nextId);
                    if (nextStudent) {
                      notifyInfo(
                        `Loaded career profile for ${nextStudent.fullName}.`,
                        "Student Switched",
                        "career-student-switch"
                      );
                    }
                  }}
                />
              </div>

              <Link
                to="/students"
                className="text-xs text-[#A78BFA] hover:underline whitespace-nowrap"
              >
                Edit Profile
              </Link>
            </div>
          </div>

          {/* Connected Data Sources Readiness Strip + Interest Editor */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Connected Data Signals */}
            <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  Connected Data Sources
                </h2>
                <span className="text-xs text-[#71717A]">Live profile signals</span>
              </div>

              <div className="divide-y divide-white/[0.06] text-xs">
                <div className="py-3 first:pt-0 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-[#F4F4F6]">
                      <FileSearch className="w-3.5 h-3.5 text-[#A78BFA]" />
                      <span>Resume Analyzer</span>
                    </div>
                    {latestResume ? (
                      <p className="text-[#A1A1AA]">
                        {latestResume.fileName} · {latestResume.technicalSkills.length} technical ·{" "}
                        {latestResume.softSkills.length} soft skills
                      </p>
                    ) : (
                      <p className="text-[#E5C158]">
                        No analyzed resume yet. Technical &amp; soft skill weights rebalanced.
                      </p>
                    )}
                  </div>
                  <Link
                    to="/resume"
                    className="text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
                  >
                    {latestResume ? "View" : "Upload"}
                  </Link>
                </div>

                <div className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-[#F4F4F6]">
                      <LineChartIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Performance Analysis</span>
                    </div>
                    {latestAssessment && liveEvaluation?.sourceSummary.academicApi !== null ? (
                      <p className="text-[#A1A1AA] font-mono-tabular">
                        {latestAssessment.assessmentDate} · Indicator{" "}
                        {liveEvaluation?.sourceSummary.academicApi}/100
                      </p>
                    ) : (
                      <p className="text-[#A1A1AA]">
                        No assessment logged yet. Using academic track if provided.
                      </p>
                    )}
                  </div>
                  <Link
                    to="/performance"
                    className="text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
                  >
                    {latestAssessment ? "View" : "Record"}
                  </Link>
                </div>

                <div className="py-3 last:pb-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F4F4F6]">Academic Profile</span>
                    <span className="text-[#71717A]">{selectedStudent?.academicLevel}</span>
                  </div>
                  <p className="text-[#A1A1AA]">
                    {selectedStudent?.majorOrTrack || selectedStudent?.targetGoal
                      ? [
                          selectedStudent.majorOrTrack,
                          selectedStudent.targetGoal
                            ? `Goal: ${selectedStudent.targetGoal}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "Major/track and target goal not set yet."}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Student Career Interests Editor */}
            <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F4F4F6]">
                    Student Career Interests
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Select preferred domains ({interestDraft.length}/12) to personalize career
                    compatibility weighting
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!interestsChanged || savingInterests}
                  onClick={() => void handleSaveInterests()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingInterests ? "Saving..." : "Save Interests"}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {CAREER_INTEREST_OPTIONS.map((option) => {
                  const selected = interestDraft.some(
                    (i) => i.toLowerCase() === option.toLowerCase()
                  );
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleInterest(option)}
                      aria-pressed={selected}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? "bg-[#7C3AED]/25 border-[#7C3AED]/60 text-[#F4F4F6]"
                          : "bg-[#0E0E12] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F6] hover:border-white/[0.18]"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
                {interestDraft
                  .filter(
                    (custom) =>
                      !CAREER_INTEREST_OPTIONS.some(
                        (opt) => opt.toLowerCase() === custom.toLowerCase()
                      )
                  )
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleInterest(custom)}
                      aria-pressed={true}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#E5C158] cursor-pointer"
                    >
                      {custom} ×
                    </button>
                  ))}
              </div>

              <form onSubmit={handleAddCustomInterest} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={60}
                  value={customInterestInput}
                  onChange={(e) => setCustomInterestInput(e.target.value)}
                  placeholder="Add custom interest (e.g., Robotics, FinTech)..."
                  className="flex-1 bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-1.5 text-xs sm:text-sm text-[#F4F4F6] placeholder-[#52525B] focus:outline-none focus:border-[#7C3AED]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {interestsChanged && (
                <p className="text-[11px] text-[#E5C158]">
                  Unsaved interest changes — click &ldquo;Save Interests&rdquo; to persist and
                  recalculate recommendations.
                </p>
              )}
            </div>
          </section>

          {/* Historical Snapshot Banner when inspecting an older saved run */}
          {activeView?.isHistorical && (
            <div className="bg-[#15151C] border border-[#7C3AED]/40 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[#E4E4E7]">
                <BookmarkCheck className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <span>
                  Viewing saved snapshot from{" "}
                  <span className="font-mono-tabular text-[#F4F4F6]">
                    {formatTimestamp(activeView.createdAtMillis)}
                  </span>
                  .
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSnapshotId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF37] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Return to Live Profile Calculation</span>
              </button>
            </div>
          )}

          {/* Insufficient Data State OR Active Recommendations Dashboard */}
          {!activeView || activeView.insufficientData ? (
            <EmptyState
              icon={Briefcase}
              title={`Not enough data yet for ${selectedStudent?.fullName ?? "this student"}`}
              description="Career Compatibility Scores require at least one real student signal—upload a resume in Resume Analyzer, log an assessment in Performance Analysis, add an academic track, or save career interests above."
              actionLabel="Upload Resume in Resume Analyzer"
              onAction={() => {
                navigate("/resume");
              }}
              secondaryNote="PathForge AI never invents skills, grades, or synthetic match scores when student records are missing."
            />
          ) : (
            <>
              {/* Active Weighting & Missing-Source Transparency Bar */}
              <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {!activeView.availableComponents.technical ||
                  !activeView.sourceSummary.hasAssessment ? (
                    <AlertTriangle className="w-4 h-4 text-[#E5C158] shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    <span className="text-[#F4F4F6] font-medium">Active Weighting:</span>{" "}
                    {activeView.methodologyNote}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={explainingWithAi}
                    onClick={() => void handleExplainCurrentView()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>
                      {explainingWithAi
                        ? "Explaining..."
                        : activeView.aiExplanation
                          ? "Refresh Gemini Explanation"
                          : "Explain Matches with Gemini"}
                    </span>
                  </button>
                </div>
              </div>

              {aiExplainError && (
                <ErrorState title="Gemini explanation unavailable" message={aiExplainError} />
              )}

              {/* Top 3 Recommended Career Paths */}
              <section aria-label="Top three recommended career paths" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-[#F4F4F6]">
                      Top 3 Recommended Career Paths
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Ranked by deterministic Career Compatibility Score (profile alignment, not
                      hiring probability)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                  {topThree.map((item, idx) => (
                    <article
                      key={item.careerId}
                      className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 flex flex-col justify-between gap-5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono-tabular text-xs text-[#D4AF37]">
                            0{idx + 1} · {item.matchLevel}
                          </span>
                          <span
                            className={`font-mono-tabular text-2xl font-semibold ${getMatchLevelColor(
                              item.matchLevel
                            )}`}
                          >
                            {item.compatibilityScore}%
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-semibold text-[#F4F4F6]">{item.title}</h3>
                          <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        <p className="text-xs text-[#E4E4E7] leading-relaxed pt-2 border-t border-white/[0.06]">
                          {item.whyRecommended}
                        </p>

                        <div className="space-y-2 pt-1 text-xs">
                          <div>
                            <span className="text-[#71717A]">Matched Skills: </span>
                            <span className="text-emerald-300">
                              {[...item.matchedRequiredSkills, ...item.matchedOptionalSkills]
                                .length > 0
                                ? [
                                    ...item.matchedRequiredSkills,
                                    ...item.matchedOptionalSkills,
                                  ]
                                    .slice(0, 6)
                                    .join(", ")
                                : "None matched"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#71717A]">Priority Gaps: </span>
                            <span className="text-[#E5C158]">
                              {item.missingSkills.length > 0
                                ? item.missingSkills.slice(0, 5).join(", ")
                                : "None"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-tabular text-[#71717A]">
                          Tech{" "}
                          {item.componentScores.technical !== null
                            ? `${item.componentScores.technical}%`
                            : "N/A"}{" "}
                          · Acad{" "}
                          {item.componentScores.academic !== null
                            ? `${item.componentScores.academic}%`
                            : "N/A"}
                        </span>

                        <button
                          type="button"
                          onClick={() => setDetailCareerId(item.careerId)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>Explore Role</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* Compatibility Chart + Top-3 Side-by-Side Comparison */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Compatibility Score Distribution
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Deterministic compatibility scores across all 8 curated roles
                    </p>
                  </div>

                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        layout="vertical"
                        margin={{ top: 6, right: 18, left: 6, bottom: 6 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis
                          type="number"
                          domain={[0, 100]}
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 12 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="shortTitle"
                          width={136}
                          stroke="#71717A"
                          tick={{ fill: "#E4E4E7", fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#1C1C26",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: "8px",
                            color: "#F4F4F6",
                            fontSize: "12px",
                          }}
                          formatter={(
                            value: unknown,
                            _name: unknown,
                            props: {
                              payload?: {
                                title?: string;
                                matchLevel?: string;
                                matchedCount?: number;
                                missingCount?: number;
                              };
                            }
                          ) => [
                            `${value}% (${props?.payload?.matchLevel ?? ""}) · ${
                              props?.payload?.matchedCount ?? 0
                            } matched, ${props?.payload?.missingCount ?? 0} gaps`,
                            props?.payload?.title ?? "Career",
                          ]}
                        />
                        <Bar dataKey="score" radius={[0, 4, 4, 0]} maxBarSize={22}>
                          {chartData.map((entry) => (
                            <Cell key={entry.careerId} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Top 3 Comparison Table */}
                <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#D4AF37]" />
                      <div>
                        <h2 className="text-base font-semibold text-[#F4F4F6]">
                          Top 3 Career Comparison
                        </h2>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">
                          Component scores and missing skill priorities side by side
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                          <th className="py-3 px-4">Dimension</th>
                          {topThree.map((item) => (
                            <th key={item.careerId} className="py-3 px-4 text-[#F4F4F6]">
                              {item.title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-xs">
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA]">Compatibility</td>
                          {topThree.map((item) => (
                            <td
                              key={item.careerId}
                              className={`py-3 px-4 font-mono-tabular font-semibold ${getMatchLevelColor(
                                item.matchLevel
                              )}`}
                            >
                              {item.compatibilityScore}% · {item.matchLevel}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA]">Technical Score</td>
                          {topThree.map((item) => (
                            <td key={item.careerId} className="py-3 px-4 font-mono-tabular text-[#F4F4F6]">
                              {item.componentScores.technical !== null
                                ? `${item.componentScores.technical}%`
                                : "Unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA]">Academic Score</td>
                          {topThree.map((item) => (
                            <td key={item.careerId} className="py-3 px-4 font-mono-tabular text-[#F4F4F6]">
                              {item.componentScores.academic !== null
                                ? `${item.componentScores.academic}%`
                                : "Unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA]">Soft Skills</td>
                          {topThree.map((item) => (
                            <td key={item.careerId} className="py-3 px-4 font-mono-tabular text-[#F4F4F6]">
                              {item.componentScores.soft !== null
                                ? `${item.componentScores.soft}%`
                                : "Unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA]">Interest Alignment</td>
                          {topThree.map((item) => (
                            <td key={item.careerId} className="py-3 px-4 font-mono-tabular text-[#F4F4F6]">
                              {item.componentScores.interest !== null
                                ? `${item.componentScores.interest}%`
                                : "Unavailable"}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-3 px-4 text-[#A1A1AA] align-top">Top Missing Skills</td>
                          {topThree.map((item) => (
                            <td key={item.careerId} className="py-3 px-4 text-[#E5C158] align-top">
                              {item.missingSkills.length > 0
                                ? item.missingSkills.slice(0, 4).join(", ")
                                : "None"}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>

              {/* Grounded Gemini AI Explanation Panel */}
              {activeView.aiExplanation && (
                <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                      <h2 className="text-base font-semibold text-[#F4F4F6]">
                        Gemini Career Profile Explanation
                      </h2>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#71717A]">
                      {activeView.aiExplanation.model} · Grounded in actual profile evidence
                    </span>
                  </div>

                  <p className="text-sm text-[#E4E4E7] leading-relaxed">
                    {activeView.aiExplanation.executiveSummary}
                  </p>

                  {activeView.aiExplanation.topMatchAnalysis.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {activeView.aiExplanation.topMatchAnalysis.map((entry, idx) => (
                        <div
                          key={`${entry.careerTitle}-${idx}`}
                          className="bg-[#0E0E12] border border-white/[0.08] rounded-lg p-4 space-y-2.5"
                        >
                          <h3 className="text-sm font-semibold text-[#F4F4F6]">
                            {entry.careerTitle}
                          </h3>
                          <p className="text-xs text-[#A1A1AA] leading-relaxed">
                            {entry.rationale}
                          </p>
                          {entry.keyStrengths.length > 0 && (
                            <div className="text-xs">
                              <span className="text-emerald-300 font-medium">Strengths: </span>
                              <span className="text-[#E4E4E7]">
                                {entry.keyStrengths.join(" · ")}
                              </span>
                            </div>
                          )}
                          {entry.priorityGaps.length > 0 && (
                            <div className="text-xs">
                              <span className="text-[#E5C158] font-medium">Gaps: </span>
                              <span className="text-[#A1A1AA]">
                                {entry.priorityGaps.join(" · ")}
                              </span>
                            </div>
                          )}
                          <p className="text-xs text-[#A78BFA] pt-1 border-t border-white/[0.06]">
                            Next: {entry.realisticNextStep}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="bg-[#0E0E12] border border-white/[0.06] rounded-lg p-4 space-y-1">
                      <p className="text-xs font-semibold text-[#F4F4F6]">
                        Path Comparison Summary
                      </p>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        {activeView.aiExplanation.pathComparison}
                      </p>
                    </div>
                    <div className="bg-[#0E0E12] border border-white/[0.06] rounded-lg p-4 space-y-1">
                      <p className="text-xs font-semibold text-[#E5C158]">
                        Evidence &amp; Scope Note
                      </p>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        {activeView.aiExplanation.cautionNote}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* Explore All 8 Curated Career Paths */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      All Curated Career Profiles ({filteredAllRecommendations.length})
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Explore every role in the dataset, inspect skill gaps, and compare readiness
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#0E0E12] border border-white/[0.08] rounded-lg self-start sm:self-auto">
                    {(["All", "Strong Match", "Moderate Match", "Emerging Match"] as const).map(
                      (tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setMatchFilter(tier)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            matchFilter === tier
                              ? "bg-[#7C3AED] text-white"
                              : "text-[#A1A1AA] hover:text-[#F4F4F6]"
                          }`}
                        >
                          {tier === "All" ? "All" : tier.replace(" Match", "")}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredAllRecommendations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#71717A]">
                    No career roles match the &ldquo;{matchFilter}&rdquo; filter for the current
                    student profile.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                          <th className="py-3 px-5">Career Role</th>
                          <th className="py-3 px-4 text-right">Score</th>
                          <th className="py-3 px-4">Match Level</th>
                          <th className="py-3 px-4">Matched Technical</th>
                          <th className="py-3 px-4">Priority Gaps</th>
                          <th className="py-3 px-5 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                        {filteredAllRecommendations.map((item) => (
                          <tr key={item.careerId} className="hover:bg-white/[0.02]">
                            <td className="py-3.5 px-5">
                              <p className="font-medium text-[#F4F4F6]">{item.title}</p>
                              <p className="text-xs text-[#71717A] line-clamp-1 max-w-[280px]">
                                {item.description}
                              </p>
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono-tabular font-semibold ${getMatchLevelColor(
                                item.matchLevel
                              )}`}
                            >
                              {item.compatibilityScore}%
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#E4E4E7] whitespace-nowrap">
                              {item.matchLevel}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#A1A1AA] max-w-[200px] truncate">
                              {item.matchedRequiredSkills.length > 0
                                ? item.matchedRequiredSkills.join(", ")
                                : "None matched"}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#E5C158] max-w-[200px] truncate">
                              {item.missingSkills.length > 0
                                ? item.missingSkills.slice(0, 3).join(", ")
                                : "None"}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <button
                                type="button"
                                onClick={() => setDetailCareerId(item.careerId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F4F4F6] cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#A78BFA]" />
                                <span>Inspect</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* Saved Career Recommendation History */}
          <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  Saved Recommendation History ({selectedStudent?.fullName})
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Historical compatibility snapshots stored in Cloud Firestore
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                  {savedHistory.length} snapshot{savedHistory.length === 1 ? "" : "s"}
                </span>
                {liveEvaluation && !liveEvaluation.insufficientData && (
                  <button
                    type="button"
                    disabled={generatingSnapshot}
                    onClick={() => void handleSaveSnapshot(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Save Deterministic Snapshot</span>
                  </button>
                )}
              </div>
            </div>

            {savedHistory.length === 0 ? (
              <div className="p-6 text-xs text-[#71717A] text-center">
                No recommendation snapshots saved for {selectedStudent?.fullName ?? "this student"}{" "}
                yet. Use &ldquo;Save Recommendation Snapshot&rdquo; above to archive a versioned
                evaluation.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                      <th className="py-3 px-5">Saved Date</th>
                      <th className="py-3 px-4">Top Match</th>
                      <th className="py-3 px-4">Sources Used</th>
                      <th className="py-3 px-4">Gemini</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                    {savedHistory.map((item) => {
                      const top = item.recommendations[0];
                      const isViewing = inspectedSnapshotId === item.id;
                      const sources: string[] = [];
                      if (item.sourceSummary.hasResume) sources.push("Resume");
                      if (item.sourceSummary.hasAssessment) sources.push("Assessment");
                      if (item.sourceSummary.hasInterests) sources.push("Interests");
                      if (item.sourceSummary.hasAcademicProfile) sources.push("Track");

                      return (
                        <tr
                          key={item.id}
                          className={isViewing ? "bg-[#7C3AED]/[0.08]" : "hover:bg-white/[0.02]"}
                        >
                          <td className="py-3 px-5 font-mono-tabular text-xs text-[#F4F4F6] whitespace-nowrap">
                            {formatTimestamp(item.createdAt?.toMillis?.())}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#E4E4E7]">
                            {top ? (
                              <span>
                                {top.title}{" "}
                                <span className="font-mono-tabular text-[#D4AF37]">
                                  · {top.compatibilityScore}%
                                </span>
                              </span>
                            ) : (
                              "Recorded"
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                            {sources.join(" · ") || "Profile"}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                            {item.aiExplanation ? "Included" : "Score only"}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedSnapshotId(isViewing ? null : item.id)
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                                  isViewing
                                    ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                    : "bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F4F4F6]"
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isViewing ? "Viewing" : "Inspect"}</span>
                              </button>

                              {confirmDeleteId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteSnapshot(item)}
                                    className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded bg-white/[0.06] text-[#A1A1AA] text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  aria-label="Delete saved recommendation"
                                  title="Delete snapshot"
                                  className="p-1.5 rounded-md text-[#71717A] hover:text-red-400 hover:bg-white/[0.06] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Detailed Career View Modal */}
      {activeView && (
        <CareerDetailModal
          open={Boolean(detailRecommendation)}
          recommendation={detailRecommendation}
          careerProfile={detailCareerProfile}
          activeWeights={activeView.activeWeights}
          onClose={() => setDetailCareerId(null)}
        />
      )}
    </motion.div>
  );
}

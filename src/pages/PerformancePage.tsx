import {
  Eye,
  Info,
  LineChart as LineChartIcon,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AssessmentFormModal } from "../components/performance/AssessmentFormModal";
import { RiskBadge } from "../components/performance/RiskBadge";
import { CustomSelect } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useStudents } from "../contexts/StudentsContext";
import { generateServerAiResponse } from "../lib/api";
import {
  DEFAULT_RISK_THRESHOLDS,
  evaluateAcademicPerformance,
} from "../lib/performanceCalculator";
import type {
  RiskThresholds,
  StudentAssessment,
  StudentAssessmentInput,
} from "../types/domain";

export function PerformancePage() {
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

  const {
    getAssessmentsForStudent,
    loading: assessmentsLoading,
    error: assessmentsError,
    addAssessment,
    updateAssessment,
    deleteAssessment,
    retryLoad: retryAssessments,
  } = useAssessments();

  const { notifySuccess, notifyInfo, notifyError } = useNotifications();

  // Configurable risk thresholds
  const [thresholds, setThresholds] = useState<RiskThresholds>(DEFAULT_RISK_THRESHOLDS);
  const [showThresholdPanel, setShowThresholdPanel] = useState(false);
  const [lowDraft, setLowDraft] = useState(String(DEFAULT_RISK_THRESHOLDS.lowRiskMin));
  const [modDraft, setModDraft] = useState(String(DEFAULT_RISK_THRESHOLDS.moderateRiskMin));
  const [thresholdError, setThresholdError] = useState<string | null>(null);

  // Modal & selected assessment inspection
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingAssessment, setEditingAssessment] = useState<StudentAssessment | null>(null);
  const [inspectedAssessmentId, setInspectedAssessmentId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Optional Gemini explanation state (grounded strictly in real deterministic values)
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const studentAssessments = useMemo(
    () => getAssessmentsForStudent(selectedStudentId),
    [getAssessmentsForStudent, selectedStudentId]
  );

  // Latest assessment (assessments are sorted newest first)
  const latestAssessment = studentAssessments[0] ?? null;

  // Currently inspected assessment (defaults to latest)
  const activeAssessment = useMemo(() => {
    if (inspectedAssessmentId) {
      const found = studentAssessments.find((a) => a.id === inspectedAssessmentId);
      if (found) return found;
    }
    return latestAssessment;
  }, [inspectedAssessmentId, studentAssessments, latestAssessment]);

  const activeEvaluation = useMemo(() => {
    if (!activeAssessment) return null;
    return evaluateAcademicPerformance(activeAssessment, thresholds);
  }, [activeAssessment, thresholds]);

  const latestEvaluation = useMemo(() => {
    if (!latestAssessment) return null;
    return evaluateAcademicPerformance(latestAssessment, thresholds);
  }, [latestAssessment, thresholds]);

  // Chronological series for Recharts (oldest -> newest)
  const chartData = useMemo(() => {
    return [...studentAssessments]
      .sort((a, b) => a.assessmentDate.localeCompare(b.assessmentDate))
      .map((item) => {
        const evalResult = evaluateAcademicPerformance(item, thresholds);
        return {
          id: item.id,
          date: item.assessmentDate,
          api: evalResult.academicPerformanceIndicator,
          attendance: evalResult.attendancePercentage,
          internalPct: evalResult.internalPercentage,
          assignmentPct: evalResult.assignmentPercentage,
          previousPct: evalResult.previousExamPercentage,
          studyHours: item.studyHoursPerWeek,
        };
      });
  }, [studentAssessments, thresholds]);

  const handleOpenCreate = () => {
    setModalMode("create");
    setEditingAssessment(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (assessment: StudentAssessment) => {
    setModalMode("edit");
    setEditingAssessment(assessment);
    setModalOpen(true);
  };

  const handleSaveAssessment = async (
    targetStudentId: string,
    input: StudentAssessmentInput,
    assessmentId?: string
  ) => {
    setAiExplanation(null);

    if (modalMode === "edit" && assessmentId) {
      await updateAssessment(targetStudentId, assessmentId, input);
      notifySuccess(
        `Updated assessment record (${input.assessmentDate}).`,
        "Assessment Updated"
      );
    } else {
      const newId = await addAssessment(targetStudentId, input);
      if (targetStudentId !== selectedStudentId) {
        setSelectedStudentId(targetStudentId);
      }
      setInspectedAssessmentId(newId);
      notifySuccess(
        `Saved new assessment record (${input.assessmentDate}).`,
        "Assessment Saved"
      );
    }
  };

  const handleDeleteAssessment = async (assessment: StudentAssessment) => {
    try {
      await deleteAssessment(assessment.studentId, assessment.id);
      if (inspectedAssessmentId === assessment.id) {
        setInspectedAssessmentId(null);
      }
      setConfirmDeleteId(null);
      notifySuccess(
        `Deleted assessment from ${assessment.assessmentDate}.`,
        "Assessment Deleted"
      );
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not delete assessment record.",
        "Delete Failed"
      );
    }
  };

  const handleApplyThresholds = (e: FormEvent) => {
    e.preventDefault();
    setThresholdError(null);
    const low = Number(lowDraft);
    const mod = Number(modDraft);
    if (!Number.isFinite(low) || !Number.isFinite(mod) || mod <= 0 || low > 100 || mod >= low) {
      const msg = "Thresholds must satisfy 0 < Moderate Risk Min < Low Risk Min <= 100.";
      setThresholdError(msg);
      notifyError(msg, "Invalid Thresholds");
      return;
    }
    setThresholds({ lowRiskMin: low, moderateRiskMin: mod });
    setShowThresholdPanel(false);
    notifySuccess(
      `Applied thresholds (Moderate >= ${mod}, Low >= ${low}).`,
      "Thresholds Updated"
    );
  };

  const handleResetThresholds = () => {
    setThresholds(DEFAULT_RISK_THRESHOLDS);
    setLowDraft(String(DEFAULT_RISK_THRESHOLDS.lowRiskMin));
    setModDraft(String(DEFAULT_RISK_THRESHOLDS.moderateRiskMin));
    setThresholdError(null);
    notifyInfo("Reset risk thresholds to defaults (50 / 75).", "Thresholds Reset");
  };

  const handleGenerateAiExplanation = async () => {
    if (!selectedStudent || !activeAssessment || !activeEvaluation) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const prompt = [
        `Student: ${selectedStudent.fullName} (${selectedStudent.academicLevel}${
          selectedStudent.majorOrTrack ? `, ${selectedStudent.majorOrTrack}` : ""
        })`,
        `Assessment Date: ${activeAssessment.assessmentDate}`,
        `Weighted Academic Performance Indicator: ${activeEvaluation.academicPerformanceIndicator}/100 (${activeEvaluation.riskLevel})`,
        `Thresholds: Low Risk >= ${thresholds.lowRiskMin}, Moderate Risk >= ${thresholds.moderateRiskMin}`,
        `Attendance: ${activeEvaluation.attendancePercentage}% (30% weight -> ${activeEvaluation.contributions.attendance}/30 pts)`,
        `Internal Examination: ${activeAssessment.internalMarks}/${activeAssessment.internalMaxMarks} (${activeEvaluation.internalPercentage}%, 40% weight -> ${activeEvaluation.contributions.internal}/40 pts)`,
        `Assignments: ${activeAssessment.assignmentMarks}/${activeAssessment.assignmentMaxMarks} (${activeEvaluation.assignmentPercentage}%, 30% weight -> ${activeEvaluation.contributions.assignment}/30 pts)`,
        `Previous Exam: ${activeAssessment.previousExamMarks}/${activeAssessment.previousExamMaxMarks} (${activeEvaluation.previousExamPercentage}%)`,
        `Study Hours/Week: ${activeAssessment.studyHoursPerWeek}`,
        `Deterministic Reasons: ${activeEvaluation.reasons.join(" | ")}`,
      ].join("\n");

      const res = await generateServerAiResponse({
        prompt,
        systemInstruction:
          "You are an academic advisor summarizing a transparent rule-based academic risk indicator. Explain ONLY the exact numbers provided in plain, constructive language in 3-4 concise bullet points focused on practical study habits. NEVER invent scores, probabilities, pass/fail predictions, or external facts.",
      });
      setAiExplanation(res.text);
      notifyInfo("Generated Gemini narrative from recorded scores.", "AI Summary Ready");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not generate explanation.";
      setAiError(msg);
      notifyError(msg, "AI Summary Unavailable");
    } finally {
      setAiLoading(false);
    }
  };

  const loading = studentsLoading || assessmentsLoading;
  const error = studentsError || assessmentsError;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      <SectionHeader
        kicker="Academic Risk & Telemetry"
        title="Performance Analysis"
        description="Record real student assessments, evaluate transparent weighted academic risk indicators, and inspect longitudinal trends."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowThresholdPanel((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>
                Thresholds ({thresholds.moderateRiskMin}/{thresholds.lowRiskMin})
              </span>
            </button>

            {students.length > 0 && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add Assessment</span>
              </button>
            )}
          </div>
        }
      />

      {/* Configurable Risk Thresholds Drawer */}
      {showThresholdPanel && (
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F4F4F6]">
                Configure Academic Risk Thresholds
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Formula: (Attendance × 30%) + (Internal Exam % × 40%) + (Assignment % × 30%)
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetThresholds}
              className="inline-flex items-center gap-1.5 text-xs text-[#D4AF37] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults (50 / 75)
            </button>
          </div>

          {thresholdError && (
            <ErrorState title="Invalid thresholds" message={thresholdError} />
          )}

          <form
            onSubmit={handleApplyThresholds}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Low Risk Minimum API
              </label>
              <input
                type="number"
                min={2}
                max={100}
                value={lowDraft}
                onChange={(e) => setLowDraft(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Moderate Risk Minimum API
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={modDraft}
                onChange={(e) => setModDraft(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Apply Thresholds
              </button>
              <button
                type="button"
                onClick={() => setShowThresholdPanel(false)}
                className="px-3 py-2 rounded-lg bg-white/[0.05] text-[#A1A1AA] text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <LoadingState rows={4} label="Loading student performance assessments..." />
      ) : error ? (
        <ErrorState
          title="Could not load performance data"
          message={error}
          onRetry={() => {
            retryStudents();
            retryAssessments();
          }}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student profiles found"
          description="Add a student profile in Student Management first before recording academic assessments and risk indicators."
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
              <p className="text-xs text-[#A1A1AA]">Selected Student Profile</p>
              <p className="text-base font-semibold text-[#F4F4F6] truncate">
                {selectedStudent?.fullName ?? "Select a student"}
                {selectedStudent?.majorOrTrack ? (
                  <span className="text-xs font-normal text-[#A1A1AA]">
                    {" "}
                    · {selectedStudent.academicLevel} · {selectedStudent.majorOrTrack}
                  </span>
                ) : selectedStudent ? (
                  <span className="text-xs font-normal text-[#A1A1AA]">
                    {" "}
                    · {selectedStudent.academicLevel}
                  </span>
                ) : null}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <label
                  id="performance-student-select-label"
                  htmlFor="performance-student-select"
                  className="text-xs text-[#A1A1AA] whitespace-nowrap shrink-0"
                >
                  Switch Student:
                </label>
                <CustomSelect
                  id="performance-student-select"
                  labelledBy="performance-student-select-label"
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
                    setSelectedStudentId(nextValue || null);
                    setInspectedAssessmentId(null);
                    setAiExplanation(null);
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

          {studentAssessments.length === 0 || !latestAssessment || !latestEvaluation ? (
            <EmptyState
              icon={LineChartIcon}
              title={`No assessments recorded for ${selectedStudent?.fullName ?? "this student"}`}
              description="Record attendance, internal exam marks, assignment marks, study hours, and previous examination marks to calculate the transparent weighted performance indicator and populate Recharts visualizations."
              actionLabel="Add First Assessment"
              onAction={handleOpenCreate}
            />
          ) : (
            <>
              {/* Transparency Notice */}
              <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-3.5 flex items-start gap-3">
                <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  <span className="text-[#F4F4F6] font-medium">
                    Rule-Based Indicator Methodology:
                  </span>{" "}
                  Academic Performance Indicator = (Attendance × 30%) + (Internal Exam % × 40%) +
                  (Assignment % × 30%). Thresholds: Low Risk (&ge; {thresholds.lowRiskMin}),
                  Moderate Risk ({thresholds.moderateRiskMin} to &lt; {thresholds.lowRiskMin}), High
                  Risk (&lt; {thresholds.moderateRiskMin}). This is a transparent rule-based
                  indicator, not a machine learning model, scientifically validated prediction, or
                  probability of passing an examination.
                </p>
              </div>

              {/* Latest Performance Overview Strip */}
              <section aria-label="Latest student performance overview" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F4F4F6]">
                    Latest Assessment Snapshot ({latestAssessment.assessmentDate})
                  </h2>
                  <RiskBadge level={latestEvaluation.riskLevel} size="md" />
                </div>

                <div className="bg-[#15151C] border border-white/[0.08] rounded-xl grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-white/[0.08]">
                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Indicator (API)</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {latestEvaluation.academicPerformanceIndicator}
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5">out of 100</p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Attendance</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {latestEvaluation.attendancePercentage}%
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5">30% weight</p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Internal Exam</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {latestEvaluation.internalPercentage}%
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
                      {latestAssessment.internalMarks} / {latestAssessment.internalMaxMarks}
                    </p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Assignments</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {latestEvaluation.assignmentPercentage}%
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
                      {latestAssessment.assignmentMarks} / {latestAssessment.assignmentMaxMarks}
                    </p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Study Hours</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#D4AF37] mt-1">
                      {latestAssessment.studyHoursPerWeek}
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5">hrs / week</p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs text-[#A1A1AA]">Previous Exam</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {latestEvaluation.previousExamPercentage}%
                    </p>
                    <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
                      {latestAssessment.previousExamMarks} / {latestAssessment.previousExamMaxMarks}
                    </p>
                  </div>
                </div>
              </section>

              {/* Inspected Assessment Factor Breakdown + Recommendations */}
              {activeAssessment && activeEvaluation && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Factor Contributions & Reasons */}
                  <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-[#F4F4F6]">
                          Risk Factor Breakdown ({activeAssessment.assessmentDate})
                        </h2>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">
                          Weighted points and individual evaluation for each factor
                        </p>
                      </div>
                      <RiskBadge level={activeEvaluation.riskLevel} />
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {activeEvaluation.factors.map((factor) => (
                        <div key={factor.key} className="py-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <span className="text-sm font-medium text-[#F4F4F6]">
                                {factor.label}
                              </span>
                              <span className="text-xs text-[#71717A] ml-2">
                                {factor.weightPercent}% weight · Raw: {factor.rawSummary}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0 font-mono-tabular text-xs">
                              <span className="text-[#F4F4F6] font-semibold">
                                {factor.contribution} / {factor.maxContribution} pts
                              </span>
                              <span
                                className={
                                  factor.status === "Strong"
                                    ? "text-emerald-300"
                                    : factor.status === "Needs Attention"
                                      ? "text-[#E5C158]"
                                      : "text-red-300"
                                }
                              >
                                {factor.status}
                              </span>
                            </div>
                          </div>

                          <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                factor.status === "Strong"
                                  ? "bg-[#7C3AED]"
                                  : factor.status === "Needs Attention"
                                    ? "bg-[#D4AF37]"
                                    : "bg-red-500"
                              }`}
                              style={{ width: `${factor.percentage}%` }}
                            />
                          </div>
                          <p className="text-xs text-[#A1A1AA]">{factor.explanation}</p>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-2">
                      <h3 className="text-xs font-semibold text-[#F4F4F6]">
                        Exact Reasons for Assigned Risk Category
                      </h3>
                      <ul className="space-y-1.5">
                        {activeEvaluation.reasons.map((reason, idx) => (
                          <li key={idx} className="text-xs text-[#A1A1AA] leading-relaxed">
                            · {reason}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {activeAssessment.notes && (
                      <div className="pt-2 border-t border-white/[0.06]">
                        <p className="text-xs font-medium text-[#F4F4F6]">Advisor Notes</p>
                        <p className="text-xs text-[#A1A1AA] mt-1">{activeAssessment.notes}</p>
                      </div>
                    )}
                  </div>

                  {/* Right: Factor-Specific Improvement Recommendations + Optional Gemini Summary */}
                  <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
                    <div className="border-b border-white/[0.06] pb-4">
                      <h2 className="text-base font-semibold text-[#F4F4F6]">
                        Targeted Recommendations
                      </h2>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">
                        Action items derived directly from weak or declining factors
                      </p>
                    </div>

                    <ul className="divide-y divide-white/[0.06]">
                      {activeEvaluation.recommendations.map((rec, idx) => (
                        <li key={idx} className="py-3 text-sm text-[#F4F4F6] leading-relaxed">
                          <span className="font-mono-tabular text-xs text-[#D4AF37] mr-2">
                            0{idx + 1}.
                          </span>
                          <span className="text-xs sm:text-sm text-[#E4E4E7]">{rec}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-3 border-t border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-[#A1A1AA]">
                          Optional AI Narrative (uses recorded numbers only)
                        </span>
                        <button
                          type="button"
                          disabled={aiLoading}
                          onClick={() => void handleGenerateAiExplanation()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
                          <span>{aiLoading ? "Summarizing..." : "Explain with Gemini"}</span>
                        </button>
                      </div>

                      {aiError && <ErrorState title="AI summary unavailable" message={aiError} />}

                      {aiExplanation && (
                        <div className="bg-[#0E0E12] border border-white/[0.08] rounded-lg p-3.5 text-xs text-[#E4E4E7] whitespace-pre-line leading-relaxed">
                          {aiExplanation}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Interactive Performance Charts (Recharts) */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Performance Indicator &amp; Attendance Trend
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Chronological progression across logged assessment dates
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={chartData}
                        margin={{ top: 10, right: 16, left: -16, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis
                          dataKey="date"
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 12 }}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 12 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#1C1C26",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: "8px",
                            color: "#F4F4F6",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        <ReferenceLine
                          y={thresholds.lowRiskMin}
                          stroke="rgba(16, 185, 129, 0.35)"
                          strokeDasharray="4 4"
                        />
                        <ReferenceLine
                          y={thresholds.moderateRiskMin}
                          stroke="rgba(212, 175, 55, 0.35)"
                          strokeDasharray="4 4"
                        />
                        <Line
                          type="monotone"
                          dataKey="api"
                          name="Performance Indicator"
                          stroke="#8B5CF6"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: "#8B5CF6" }}
                        />
                        <Line
                          type="monotone"
                          dataKey="attendance"
                          name="Attendance %"
                          stroke="#D4AF37"
                          strokeWidth={2}
                          dot={{ r: 3.5, fill: "#D4AF37" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="border-b border-white/[0.06] pb-3">
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Exam &amp; Assignment Normalized Comparison (%)
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Internal examination vs. assignments vs. previous examination scores
                    </p>
                  </div>

                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 16, left: -16, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis
                          dataKey="date"
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 12 }}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 12 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#1C1C26",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: "8px",
                            color: "#F4F4F6",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        <Bar
                          dataKey="internalPct"
                          name="Internal Exam %"
                          fill="#7C3AED"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={28}
                        />
                        <Bar
                          dataKey="assignmentPct"
                          name="Assignment %"
                          fill="#D4AF37"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={28}
                        />
                        <Bar
                          dataKey="previousPct"
                          name="Previous Exam %"
                          fill="#52525B"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={28}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              {/* Assessment History Table */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Assessment History
                    </h2>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Inspect any assessment row to view its factor breakdown and recommendations
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                    {studentAssessments.length} record{studentAssessments.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                        <th className="py-3 px-5">Date</th>
                        <th className="py-3 px-4 text-right">Attendance</th>
                        <th className="py-3 px-4 text-right">Internal</th>
                        <th className="py-3 px-4 text-right">Assignments</th>
                        <th className="py-3 px-4 text-right">Study Hrs</th>
                        <th className="py-3 px-4 text-right">Prev. Exam</th>
                        <th className="py-3 px-4 text-right">API</th>
                        <th className="py-3 px-4">Risk Level</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-sm">
                      {studentAssessments.map((item) => {
                        const evalItem = evaluateAcademicPerformance(item, thresholds);
                        const isInspected = activeAssessment?.id === item.id;
                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              isInspected ? "bg-[#7C3AED]/[0.08]" : "hover:bg-white/[0.02]"
                            }`}
                          >
                            <td className="py-3 px-5 font-mono-tabular text-[#F4F4F6] whitespace-nowrap">
                              {item.assessmentDate}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-[#A1A1AA]">
                              {evalItem.attendancePercentage}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-[#A1A1AA] whitespace-nowrap">
                              {item.internalMarks}/{item.internalMaxMarks} ({evalItem.internalPercentage}%)
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-[#A1A1AA] whitespace-nowrap">
                              {item.assignmentMarks}/{item.assignmentMaxMarks} ({evalItem.assignmentPercentage}%)
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-[#A1A1AA]">
                              {item.studyHoursPerWeek}h
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular text-[#A1A1AA] whitespace-nowrap">
                              {item.previousExamMarks}/{item.previousExamMaxMarks}
                            </td>
                            <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#F4F4F6]">
                              {evalItem.academicPerformanceIndicator}
                            </td>
                            <td className="py-3 px-4">
                              <RiskBadge level={evalItem.riskLevel} />
                            </td>
                            <td className="py-3 px-5 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInspectedAssessmentId(item.id);
                                    setAiExplanation(null);
                                  }}
                                  title="Inspect breakdown"
                                  aria-label={`Inspect assessment from ${item.assessmentDate}`}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                                    isInspected
                                      ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                      : "bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F4F4F6]"
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{isInspected ? "Viewing" : "Inspect"}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(item)}
                                  title="Edit assessment"
                                  aria-label={`Edit assessment from ${item.assessmentDate}`}
                                  className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>

                                {confirmDeleteId === item.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteAssessment(item)}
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
                                    title="Delete assessment"
                                    aria-label={`Delete assessment from ${item.assessmentDate}`}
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
              </section>
            </>
          )}
        </div>
      )}

      {/* Assessment Create / Edit Modal */}
      {students.length > 0 && (
        <AssessmentFormModal
          open={modalOpen}
          mode={modalMode}
          students={students}
          initialStudentId={selectedStudentId ?? students[0].id}
          initialAssessment={editingAssessment}
          thresholds={thresholds}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSaveAssessment}
        />
      )}
    </motion.div>
  );
}

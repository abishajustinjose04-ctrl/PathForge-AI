import {
  AlertTriangle,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  Info,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ADMISSION_CATEGORY_OPTIONS,
  QUALIFICATION_LEVELS,
  SAMPLE_ADMISSION_COURSES,
} from "../../data/admissionData";
import { useAdmissionAssistant } from "../../contexts/AdmissionAssistantContext";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  computePercentageFromMarks,
  evaluateAdmissionEligibility,
} from "../../lib/admissionEngine";
import type {
  AdmissionEligibilityEvaluation,
  AdmissionEligibilityInput,
  AdmissionQualificationLevel,
  StudentProfile,
} from "../../types/domain";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";

interface EligibilityCheckerPanelProps {
  student: StudentProfile;
  preselectedCourseId?: string | null;
  onConsumePreselectedCourse?: () => void;
}

function mapStudentLevelToQualification(
  level: StudentProfile["academicLevel"]
): AdmissionQualificationLevel | "" {
  switch (level) {
    case "High School":
      return "High School / Class 12";
    case "Undergraduate":
      return "Undergraduate Degree";
    case "Graduate":
      return "Graduate / Master's";
    case "Bootcamp":
      return "Bootcamp / Equivalent";
    default:
      return "";
  }
}

function getStatusBadgeMeta(status: AdmissionEligibilityEvaluation["status"]) {
  switch (status) {
    case "eligible":
      return {
        label: "Eligible (Baseline Met)",
        classes: "bg-emerald-500/12 border-emerald-500/35 text-emerald-400",
      };
    case "potentially_eligible":
      return {
        label: "Potentially Eligible",
        classes: "bg-[#D4AF37]/12 border-[#D4AF37]/35 text-[#E5C158]",
      };
    case "criteria_unavailable":
      return {
        label: "Criteria Unavailable / Review Track",
        classes: "bg-amber-500/12 border-amber-500/35 text-amber-300",
      };
    default:
      return {
        label: "Insufficient Information",
        classes: "bg-white/[0.06] border-white/[0.15] text-[#A1A1AA]",
      };
  }
}

export function EligibilityCheckerPanel({
  student,
  preselectedCourseId,
  onConsumePreselectedCourse,
}: EligibilityCheckerPanelProps) {
  const {
    getEligibilityChecksForStudent,
    saveEligibilityCheck,
    deleteEligibilityCheck,
  } = useAdmissionAssistant();
  const { notify } = useNotifications();

  const savedChecks = getEligibilityChecksForStudent(student.id);

  const [qualificationLevel, setQualificationLevel] = useState<
    AdmissionQualificationLevel | ""
  >(() => mapStudentLevelToQualification(student.academicLevel));
  const [boardOrUniversity, setBoardOrUniversity] = useState("");
  const [subjectsText, setSubjectsText] = useState(student.majorOrTrack ?? "");
  const [obtainedMarksText, setObtainedMarksText] = useState("");
  const [maxMarksText, setMaxMarksText] = useState("");
  const [directPercentageText, setDirectPercentageText] = useState("");
  const [targetCourseId, setTargetCourseId] = useState<string>(
    SAMPLE_ADMISSION_COURSES[0]?.id ?? "custom"
  );
  const [customCourseTitle, setCustomCourseTitle] = useState("");
  const [preferredInstitution, setPreferredInstitution] = useState("");
  const [admissionCategory, setAdmissionCategory] = useState("");

  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<AdmissionEligibilityEvaluation | null>(null);
  const [lastSubmittedInput, setLastSubmittedInput] =
    useState<AdmissionEligibilityInput | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset form defaults cleanly when active student changes
  useEffect(() => {
    setQualificationLevel(mapStudentLevelToQualification(student.academicLevel));
    setBoardOrUniversity("");
    setSubjectsText(student.majorOrTrack ?? "");
    setObtainedMarksText("");
    setMaxMarksText("");
    setDirectPercentageText("");
    setPreferredInstitution("");
    setAdmissionCategory("");
    setFormError(null);
    setResult(null);
    setLastSubmittedInput(null);
  }, [student.id]);

  // Pre-fill course when triggered from Course Explorer
  useEffect(() => {
    if (preselectedCourseId) {
      setTargetCourseId(preselectedCourseId);
      onConsumePreselectedCourse?.();
    }
  }, [preselectedCourseId, onConsumePreselectedCourse]);

  const qualificationOptions: CustomSelectOption[] = useMemo(
    () =>
      QUALIFICATION_LEVELS.map((q) => ({
        value: q.value,
        label: q.label,
        description: q.description,
      })),
    []
  );

  const courseOptions: CustomSelectOption[] = useMemo(
    () => [
      ...SAMPLE_ADMISSION_COURSES.map((c) => ({
        value: c.id,
        label: c.title,
        description: `${c.stream} · Requires: ${c.subjectRequirements.join(", ")}`,
        badge: c.qualificationLevel,
      })),
      {
        value: "custom",
        label: "Other / Custom Target Course",
        description: "Enter any specific degree or diploma name manually",
      },
    ],
    []
  );

  const categoryOptions: CustomSelectOption[] = useMemo(
    () =>
      ADMISSION_CATEGORY_OPTIONS.map((c) => ({
        value: c.value,
        label: c.label,
        description: c.description,
      })),
    []
  );

  const parsedObtained =
    obtainedMarksText.trim() !== "" ? Number(obtainedMarksText) : null;
  const parsedMax = maxMarksText.trim() !== "" ? Number(maxMarksText) : null;
  const parsedDirectPct =
    directPercentageText.trim() !== "" ? Number(directPercentageText) : null;

  const livePercentage = useMemo(
    () =>
      computePercentageFromMarks({
        obtainedMarks: parsedObtained,
        maxMarks: parsedMax,
        directPercentage: parsedDirectPct,
      }),
    [parsedObtained, parsedMax, parsedDirectPct]
  );

  const handleEvaluate = () => {
    setFormError(null);

    if (obtainedMarksText.trim() !== "" || maxMarksText.trim() !== "") {
      if (
        parsedObtained === null ||
        !Number.isFinite(parsedObtained) ||
        parsedMax === null ||
        !Number.isFinite(parsedMax) ||
        parsedMax <= 0
      ) {
        setFormError(
          "Provide both obtained marks and valid maximum marks (> 0), or leave both blank and enter a direct percentage."
        );
        return;
      }
      if (parsedObtained < 0 || parsedObtained > parsedMax) {
        setFormError("Obtained marks cannot be negative or exceed maximum marks.");
        return;
      }
    }

    if (
      directPercentageText.trim() !== "" &&
      (parsedDirectPct === null ||
        !Number.isFinite(parsedDirectPct) ||
        parsedDirectPct < 0 ||
        parsedDirectPct > 100)
    ) {
      setFormError("Direct percentage must be a valid number between 0 and 100.");
      return;
    }

    const selectedSampleCourse = SAMPLE_ADMISSION_COURSES.find(
      (c) => c.id === targetCourseId
    );
    const resolvedCourseTitle =
      targetCourseId === "custom"
        ? customCourseTitle.trim()
        : selectedSampleCourse?.title ?? "";

    const relevantSubjects = subjectsText
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

    const input: AdmissionEligibilityInput = {
      qualificationLevel,
      boardOrUniversity: boardOrUniversity.trim(),
      relevantSubjects,
      obtainedMarks:
        obtainedMarksText.trim() !== "" && parsedObtained !== null
          ? parsedObtained
          : null,
      maxMarks:
        maxMarksText.trim() !== "" && parsedMax !== null ? parsedMax : null,
      directPercentage:
        directPercentageText.trim() !== "" && parsedDirectPct !== null
          ? parsedDirectPct
          : null,
      targetCourseId,
      targetCourseTitle: resolvedCourseTitle,
      preferredInstitution: preferredInstitution.trim(),
      admissionCategory,
    };

    const evaluation = evaluateAdmissionEligibility(input);
    setLastSubmittedInput(input);
    setResult(evaluation);
  };

  const handleSaveToFirestore = async () => {
    if (!lastSubmittedInput || !result || saving) return;
    setSaving(true);
    try {
      await saveEligibilityCheck(student.id, lastSubmittedInput, result);
      notify({
        type: "success",
        title: "Eligibility check saved",
        message: `Saved eligibility evaluation for ${student.fullName}.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Save failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not save eligibility check to Firestore.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCheck = async (checkId: string) => {
    try {
      await deleteEligibilityCheck(student.id, checkId);
      notify({
        type: "success",
        title: "Record removed",
        message: "Eligibility check deleted from student history.",
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Delete failed",
        message: err instanceof Error ? err.message : "Could not delete record.",
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Input Form */}
      <section className="lg:col-span-6 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="border-b border-white/[0.06] pb-4">
          <h3 className="text-base font-semibold text-[#F4F4F6]">
            Admission Eligibility Checker
          </h3>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Calculates aggregate percentage deterministically and checks against configured criteria only
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="elig-qualification"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              Current Qualification Level
            </label>
            <CustomSelect
              id="elig-qualification"
              ariaLabel="Current qualification level"
              value={qualificationLevel}
              onChange={(val) =>
                setQualificationLevel(val as AdmissionQualificationLevel | "")
              }
              options={qualificationOptions}
              placeholder="Select qualification level..."
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="elig-board"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              Board / Awarding University
            </label>
            <input
              id="elig-board"
              type="text"
              value={boardOrUniversity}
              onChange={(e) => setBoardOrUniversity(e.target.value)}
              placeholder="e.g., CBSE, State Board, University of..."
              maxLength={160}
              className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="elig-subjects"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              Relevant Subjects Completed (comma-separated)
            </label>
            <input
              id="elig-subjects"
              type="text"
              value={subjectsText}
              onChange={(e) => setSubjectsText(e.target.value)}
              placeholder="e.g., Mathematics, Physics, Computer Science"
              maxLength={300}
              className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="elig-obtained"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Obtained Marks
              </label>
              <input
                id="elig-obtained"
                type="number"
                min={0}
                max={10000}
                step="any"
                value={obtainedMarksText}
                onChange={(e) => setObtainedMarksText(e.target.value)}
                placeholder="e.g., 440"
                className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3 py-2 text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="elig-max"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Maximum Marks
              </label>
              <input
                id="elig-max"
                type="number"
                min={1}
                max={10000}
                step="any"
                value={maxMarksText}
                onChange={(e) => setMaxMarksText(e.target.value)}
                placeholder="e.g., 500"
                className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3 py-2 text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="elig-pct"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Or Direct %
              </label>
              <input
                id="elig-pct"
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={directPercentageText}
                onChange={(e) => setDirectPercentageText(e.target.value)}
                placeholder="e.g., 88.0"
                className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3 py-2 text-sm font-mono-tabular text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#0E0E12] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs text-[#A1A1AA]">
              {livePercentage.note}
            </span>
            <span className="font-mono-tabular text-sm font-semibold text-[#D4AF37] shrink-0">
              {livePercentage.percentage !== null
                ? `${livePercentage.percentage}%`
                : "—"}
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="elig-course"
              className="block text-xs font-medium text-[#E4E4E7]"
            >
              Target Course / Program
            </label>
            <CustomSelect
              id="elig-course"
              ariaLabel="Target course or program"
              value={targetCourseId}
              onChange={setTargetCourseId}
              options={courseOptions}
              searchable
              searchPlaceholder="Search sample courses..."
            />
          </div>

          {targetCourseId === "custom" && (
            <div className="space-y-1.5">
              <label
                htmlFor="elig-custom-course"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Custom Target Course Title
              </label>
              <input
                id="elig-custom-course"
                type="text"
                value={customCourseTitle}
                onChange={(e) => setCustomCourseTitle(e.target.value)}
                placeholder="Enter exact target degree or program name..."
                maxLength={160}
                className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="elig-inst"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Preferred Institution (Optional)
              </label>
              <input
                id="elig-inst"
                type="text"
                value={preferredInstitution}
                onChange={(e) => setPreferredInstitution(e.target.value)}
                placeholder="e.g., Target University name"
                maxLength={160}
                className="w-full bg-[#0E0E12] border border-white/[0.11] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="elig-cat"
                className="block text-xs font-medium text-[#E4E4E7]"
              >
                Admission Category (Optional)
              </label>
              <CustomSelect
                id="elig-cat"
                ariaLabel="Admission category (optional)"
                value={admissionCategory}
                onChange={setAdmissionCategory}
                options={categoryOptions}
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs text-red-400 bg-red-500/[0.08] border border-red-500/25 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}

          <button
            type="button"
            onClick={handleEvaluate}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Check Admission Eligibility</span>
          </button>
        </div>
      </section>

      {/* Evaluation Output & History */}
      <div className="lg:col-span-6 space-y-6">
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#F4F4F6]">
                Eligibility Evaluation Result
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Transparent separation between verified inputs and unconfigured institutional rules
              </p>
            </div>
            {result && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveToFirestore}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-[#0E0E12] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{saving ? "Saving..." : "Save Check"}</span>
              </button>
            )}
          </div>

          {!result ? (
            <div className="py-10 text-center space-y-2">
              <Info className="w-6 h-6 text-[#A78BFA] mx-auto" />
              <p className="text-sm font-medium text-[#F4F4F6]">
                Run a check to inspect eligibility details
              </p>
              <p className="text-xs text-[#71717A] max-w-md mx-auto">
                If official criteria for an institution are not configured, PathForge AI explicitly informs you instead of inventing minimum marks or cutoffs.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold ${
                    getStatusBadgeMeta(result.status).classes
                  }`}
                >
                  {getStatusBadgeMeta(result.status).label}
                </span>
                {result.computedPercentage !== null && (
                  <span className="font-mono-tabular text-sm font-semibold text-[#F4F4F6]">
                    Computed Score: {result.computedPercentage}%
                  </span>
                )}
              </div>

              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                  result.criteriaConfigured
                    ? "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300"
                    : "border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] text-[#E5C158]"
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{result.criteriaNotice}</span>
              </div>

              <p className="text-sm text-[#E4E4E7] leading-relaxed">
                {result.guidanceSummary}
              </p>

              {result.satisfiedCriteria.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-400">
                    Provided &amp; Aligned Criteria
                  </p>
                  <ul className="space-y-1 text-xs text-[#E4E4E7]">
                    {result.satisfiedCriteria.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.unmetCriteria.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-red-400">
                    Unmet or Mismatched Prerequisites
                  </p>
                  <ul className="space-y-1 text-xs text-red-300">
                    {result.unmetCriteria.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.unverifiedCriteria.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#D4AF37]">
                    Requires Official Institutional Verification
                  </p>
                  <ul className="space-y-1 text-xs text-[#A1A1AA]">
                    {result.unverifiedCriteria.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#D4AF37]">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[11px] text-[#71717A] border-t border-white/[0.06] pt-3">
                {result.disclaimer}
              </p>
            </div>
          )}
        </section>

        {/* Saved History */}
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h3 className="text-sm font-semibold text-[#F4F4F6]">
              Saved Eligibility Checks ({savedChecks.length})
            </h3>
          </div>
          {savedChecks.length === 0 ? (
            <p className="text-xs text-[#71717A] py-3">
              No saved eligibility checks for {student.fullName} yet.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {savedChecks.map((item) => {
                const badge = getStatusBadgeMeta(item.evaluation.status);
                return (
                  <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-[#F4F4F6] truncate">
                        {item.input.targetCourseTitle || "Target Program"}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {item.input.qualificationLevel || "Qualification N/A"}
                        {item.evaluation.computedPercentage !== null
                          ? ` · ${item.evaluation.computedPercentage}%`
                          : ""}
                        {item.input.preferredInstitution
                          ? ` · ${item.input.preferredInstitution}`
                          : ""}
                      </p>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-medium ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCheck(item.id)}
                      aria-label="Delete saved eligibility check"
                      className="p-1.5 rounded-lg text-[#71717A] hover:text-red-400 hover:bg-white/[0.05] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

import { Users, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { VALIDATION_LIMITS } from "../../config/navigation";
import { evaluateAcademicPerformance } from "../../lib/performanceCalculator";
import type {
  RiskThresholds,
  StudentAssessment,
  StudentAssessmentInput,
  StudentProfile,
} from "../../types/domain";
import { CustomSelect } from "../ui/CustomSelect";
import { ErrorState } from "../ui/ErrorState";
import { RiskBadge } from "./RiskBadge";

interface AssessmentFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  students: StudentProfile[];
  initialStudentId: string;
  initialAssessment: StudentAssessment | null;
  thresholds: RiskThresholds;
  onClose: () => void;
  onSubmit: (studentId: string, input: StudentAssessmentInput, assessmentId?: string) => Promise<void>;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AssessmentFormModal({
  open,
  mode,
  students,
  initialStudentId,
  initialAssessment,
  thresholds,
  onClose,
  onSubmit,
}: AssessmentFormModalProps) {
  const [studentId, setStudentId] = useState(initialStudentId);
  const [assessmentDate, setAssessmentDate] = useState(getTodayIso());
  const [attendancePercentage, setAttendancePercentage] = useState("85");
  const [internalMarks, setInternalMarks] = useState("75");
  const [internalMaxMarks, setInternalMaxMarks] = useState("100");
  const [assignmentMarks, setAssignmentMarks] = useState("80");
  const [assignmentMaxMarks, setAssignmentMaxMarks] = useState("100");
  const [studyHoursPerWeek, setStudyHoursPerWeek] = useState("12");
  const [previousExamMarks, setPreviousExamMarks] = useState("72");
  const [previousExamMaxMarks, setPreviousExamMaxMarks] = useState("100");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (mode === "edit" && initialAssessment) {
      setStudentId(initialAssessment.studentId);
      setAssessmentDate(initialAssessment.assessmentDate);
      setAttendancePercentage(String(initialAssessment.attendancePercentage));
      setInternalMarks(String(initialAssessment.internalMarks));
      setInternalMaxMarks(String(initialAssessment.internalMaxMarks));
      setAssignmentMarks(String(initialAssessment.assignmentMarks));
      setAssignmentMaxMarks(String(initialAssessment.assignmentMaxMarks));
      setStudyHoursPerWeek(String(initialAssessment.studyHoursPerWeek));
      setPreviousExamMarks(String(initialAssessment.previousExamMarks));
      setPreviousExamMaxMarks(String(initialAssessment.previousExamMaxMarks));
      setNotes(initialAssessment.notes ?? "");
    } else {
      setStudentId(initialStudentId || students[0]?.id || "");
      setAssessmentDate(getTodayIso());
      setAttendancePercentage("");
      setInternalMarks("");
      setInternalMaxMarks("100");
      setAssignmentMarks("");
      setAssignmentMaxMarks("100");
      setStudyHoursPerWeek("");
      setPreviousExamMarks("");
      setPreviousExamMaxMarks("100");
      setNotes("");
    }
  }, [open, mode, initialAssessment, initialStudentId, students]);

  const preview = useMemo(() => {
    const att = Number(attendancePercentage);
    const intM = Number(internalMarks);
    const intMax = Number(internalMaxMarks);
    const asgM = Number(assignmentMarks);
    const asgMax = Number(assignmentMaxMarks);
    const hrs = Number(studyHoursPerWeek);
    const prevM = Number(previousExamMarks);
    const prevMax = Number(previousExamMaxMarks);

    if (
      attendancePercentage === "" ||
      internalMarks === "" ||
      assignmentMarks === "" ||
      !Number.isFinite(att) ||
      !Number.isFinite(intM) ||
      !Number.isFinite(intMax) ||
      intMax <= 0 ||
      !Number.isFinite(asgM) ||
      !Number.isFinite(asgMax) ||
      asgMax <= 0
    ) {
      return null;
    }

    return evaluateAcademicPerformance(
      {
        attendancePercentage: Math.max(0, Math.min(100, att)),
        internalMarks: Math.max(0, Math.min(intMax, intM)),
        internalMaxMarks: intMax,
        assignmentMarks: Math.max(0, Math.min(asgMax, asgM)),
        assignmentMaxMarks: asgMax,
        studyHoursPerWeek: Number.isFinite(hrs) && hrs >= 0 ? hrs : 0,
        previousExamMarks:
          Number.isFinite(prevM) && Number.isFinite(prevMax) && prevMax > 0
            ? Math.max(0, Math.min(prevMax, prevM))
            : 0,
        previousExamMaxMarks: Number.isFinite(prevMax) && prevMax > 0 ? prevMax : 100,
      },
      thresholds
    );
  }, [
    attendancePercentage,
    internalMarks,
    internalMaxMarks,
    assignmentMarks,
    assignmentMaxMarks,
    studyHoursPerWeek,
    previousExamMarks,
    previousExamMaxMarks,
    thresholds,
  ]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!studentId) {
      setFormError("Please select a student profile.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(assessmentDate)) {
      setFormError("Please enter a valid assessment date.");
      return;
    }

    const att = Number(attendancePercentage);
    const intM = Number(internalMarks);
    const intMax = Number(internalMaxMarks);
    const asgM = Number(assignmentMarks);
    const asgMax = Number(assignmentMaxMarks);
    const hrs = Number(studyHoursPerWeek);
    const prevM = Number(previousExamMarks);
    const prevMax = Number(previousExamMaxMarks);

    if (attendancePercentage.trim() === "" || !Number.isFinite(att) || att < 0 || att > 100) {
      setFormError("Attendance percentage must be between 0 and 100.");
      return;
    }
    if (!Number.isFinite(intMax) || intMax <= 0 || intMax > 1000) {
      setFormError("Internal exam maximum marks must be between 1 and 1000.");
      return;
    }
    if (internalMarks.trim() === "" || !Number.isFinite(intM) || intM < 0 || intM > intMax) {
      setFormError(`Internal exam marks must be between 0 and ${intMax}.`);
      return;
    }
    if (!Number.isFinite(asgMax) || asgMax <= 0 || asgMax > 1000) {
      setFormError("Assignment maximum marks must be between 1 and 1000.");
      return;
    }
    if (assignmentMarks.trim() === "" || !Number.isFinite(asgM) || asgM < 0 || asgM > asgMax) {
      setFormError(`Assignment marks must be between 0 and ${asgMax}.`);
      return;
    }
    if (studyHoursPerWeek.trim() === "" || !Number.isFinite(hrs) || hrs < 0 || hrs > 168) {
      setFormError("Study hours per week must be between 0 and 168.");
      return;
    }
    if (!Number.isFinite(prevMax) || prevMax <= 0 || prevMax > 1000) {
      setFormError("Previous exam maximum marks must be between 1 and 1000.");
      return;
    }
    if (previousExamMarks.trim() === "" || !Number.isFinite(prevM) || prevM < 0 || prevM > prevMax) {
      setFormError(`Previous exam marks must be between 0 and ${prevMax}.`);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        studentId,
        {
          assessmentDate,
          attendancePercentage: att,
          internalMarks: intM,
          internalMaxMarks: intMax,
          assignmentMarks: asgM,
          assignmentMaxMarks: asgMax,
          studyHoursPerWeek: hrs,
          previousExamMarks: prevM,
          previousExamMaxMarks: prevMax,
          notes: notes.trim() || undefined,
        },
        initialAssessment?.id
      );
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save assessment record."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assessment-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#15151C] border border-white/[0.1] rounded-xl p-6 space-y-5 my-8">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div>
            <h2 id="assessment-modal-title" className="text-lg font-semibold text-[#F4F4F6]">
              {mode === "edit" ? "Edit Academic Assessment" : "Record Academic Assessment"}
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Marks are normalized against their configured maximum before calculating the indicator.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {formError && <ErrorState title="Invalid assessment input" message={formError} />}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                id="assessment-student-label"
                htmlFor="assessment-student-select"
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Student *
              </label>
              <CustomSelect
                id="assessment-student-select"
                labelledBy="assessment-student-label"
                value={studentId}
                disabled={mode === "edit"}
                searchable={students.length >= 6}
                searchPlaceholder="Search students..."
                leadingIcon={Users}
                hasError={!studentId && Boolean(formError)}
                options={students.map((s) => ({
                  value: s.id,
                  label: s.fullName,
                  description: `${s.academicLevel}${s.majorOrTrack ? ` · ${s.majorOrTrack}` : ""}`,
                  badge: s.status === "archived" ? "Archived" : undefined,
                  keywords: [s.academicLevel, s.majorOrTrack ?? ""],
                }))}
                onChange={(nextId) => setStudentId(nextId)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Assessment Date *
              </label>
              <input
                type="date"
                required
                value={assessmentDate}
                onChange={(e) => setAssessmentDate(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Attendance Percentage (0–100%) *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  required
                  value={attendancePercentage}
                  onChange={(e) => setAttendancePercentage(e.target.value)}
                  placeholder="e.g. 84"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-xs text-[#71717A] whitespace-nowrap shrink-0">
                  / 100%
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Study Hours per Week (0–168) *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={168}
                  required
                  value={studyHoursPerWeek}
                  onChange={(e) => setStudyHoursPerWeek(e.target.value)}
                  placeholder="e.g. 12"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-xs text-[#71717A] whitespace-nowrap shrink-0">
                  hrs / wk
                </span>
              </div>
            </div>
          </div>

          {/* Internal Exam Marks + Max */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Internal Examination Marks *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={Number(internalMaxMarks) || 1000}
                  required
                  value={internalMarks}
                  onChange={(e) => setInternalMarks(e.target.value)}
                  placeholder="Marks obtained"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-xs text-[#A1A1AA] font-mono-tabular whitespace-nowrap shrink-0">
                  / {internalMaxMarks || "100"} max
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Internal Exam Max Marks *
              </label>
              <input
                type="number"
                step="1"
                min={1}
                max={1000}
                required
                value={internalMaxMarks}
                onChange={(e) => setInternalMaxMarks(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          {/* Assignment Marks + Max */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Assignment Marks *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={Number(assignmentMaxMarks) || 1000}
                  required
                  value={assignmentMarks}
                  onChange={(e) => setAssignmentMarks(e.target.value)}
                  placeholder="Marks obtained"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-xs text-[#A1A1AA] font-mono-tabular whitespace-nowrap shrink-0">
                  / {assignmentMaxMarks || "100"} max
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Assignment Max Marks *
              </label>
              <input
                type="number"
                step="1"
                min={1}
                max={1000}
                required
                value={assignmentMaxMarks}
                onChange={(e) => setAssignmentMaxMarks(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          {/* Previous Exam Marks + Max */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Previous Examination Marks *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={Number(previousExamMaxMarks) || 1000}
                  required
                  value={previousExamMarks}
                  onChange={(e) => setPreviousExamMarks(e.target.value)}
                  placeholder="Marks obtained"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
                />
                <span className="text-xs text-[#A1A1AA] font-mono-tabular whitespace-nowrap shrink-0">
                  / {previousExamMaxMarks || "100"} max
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Previous Exam Max Marks *
              </label>
              <input
                type="number"
                step="1"
                min={1}
                max={1000}
                required
                value={previousExamMaxMarks}
                onChange={(e) => setPreviousExamMaxMarks(e.target.value)}
                className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] font-mono-tabular focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Advisor Notes (optional)
            </label>
            <textarea
              rows={2}
              maxLength={VALIDATION_LIMITS.ASSESSMENT_NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context on coursework, exam topics, or attendance events"
              className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          {/* Live Rule-Based Indicator Preview */}
          {preview && (
            <div className="bg-[#0E0E12] border border-white/[0.08] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#A1A1AA]">
                  Live Weighted Indicator Preview (30% Attendance · 40% Internal · 30% Assignments)
                </p>
                <p className="text-xs text-[#71717A] mt-0.5 font-mono-tabular">
                  {preview.contributions.attendance} + {preview.contributions.internal} +{" "}
                  {preview.contributions.assignment} = {preview.academicPerformanceIndicator} / 100
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono-tabular text-base font-semibold text-[#F4F4F6]">
                  {preview.academicPerformanceIndicator}
                </span>
                <RiskBadge level={preview.riskLevel} />
              </div>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-white/[0.08]">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-sm font-medium text-[#A1A1AA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {submitting
                ? "Saving..."
                : mode === "edit"
                  ? "Update Assessment"
                  : "Save Assessment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

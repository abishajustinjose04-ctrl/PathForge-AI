import {
  Archive,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { VALIDATION_LIMITS } from "../config/navigation";
import { useStudents } from "../contexts/StudentsContext";
import type { AcademicLevel, StudentProfile, StudentStatus } from "../types/domain";

const ACADEMIC_LEVELS: AcademicLevel[] = [
  "High School",
  "Undergraduate",
  "Graduate",
  "Bootcamp",
  "Other",
];

type StatusFilter = "all" | StudentStatus;
type ModalMode = "create" | "edit";

export function StudentsPage() {
  const {
    students,
    selectedStudentId,
    setSelectedStudentId,
    loading,
    error,
    addStudent,
    updateStudent,
    archiveStudent,
    restoreStudent,
    deleteStudent,
    retryLoad,
  } = useStudents();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>("create");
  const [editingStudent, setEditingStudent] = useState<StudentProfile | null>(null);

  // Controlled Form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [academicLevel, setAcademicLevel] = useState<AcademicLevel>("Undergraduate");
  const [majorOrTrack, setMajorOrTrack] = useState("");
  const [targetGoal, setTargetGoal] = useState("");
  const [formStatus, setFormStatus] = useState<"active" | "onboarding">("active");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((student) => {
      if (statusFilter !== "all" && student.status !== statusFilter) return false;
      if (!q) return true;
      return (
        student.fullName.toLowerCase().includes(q) ||
        (student.majorOrTrack ?? "").toLowerCase().includes(q) ||
        (student.targetGoal ?? "").toLowerCase().includes(q) ||
        student.academicLevel.toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, statusFilter]);

  const openCreateModal = () => {
    setModalMode("create");
    setEditingStudent(null);
    setFullName("");
    setEmail("");
    setAcademicLevel("Undergraduate");
    setMajorOrTrack("");
    setTargetGoal("");
    setFormStatus("active");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (student: StudentProfile) => {
    setModalMode("edit");
    setEditingStudent(student);
    setFullName(student.fullName);
    setEmail(student.email ?? "");
    setAcademicLevel(student.academicLevel);
    setMajorOrTrack(student.majorOrTrack ?? "");
    setTargetGoal(student.targetGoal ?? "");
    setFormStatus(student.status === "onboarding" ? "onboarding" : "active");
    setFormError(null);
    setActionError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingStudent(null);
    setFormError(null);
  };

  const handleSubmitStudent = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setFormError("Full name is required.");
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError("Please enter a valid email address or leave the email field blank.");
      return;
    }

    setSubmitting(true);
    try {
      if (modalMode === "edit") {
        if (!editingStudent) {
          throw new Error("No student record selected for editing.");
        }
        await updateStudent(editingStudent.id, {
          fullName: trimmedName,
          email: trimmedEmail || undefined,
          academicLevel,
          majorOrTrack: majorOrTrack.trim() || undefined,
          targetGoal: targetGoal.trim() || undefined,
          status: formStatus,
        });
        setSuccessMessage(`Updated profile for ${trimmedName}.`);
      } else {
        await addStudent({
          fullName: trimmedName,
          email: trimmedEmail || undefined,
          academicLevel,
          majorOrTrack: majorOrTrack.trim() || undefined,
          targetGoal: targetGoal.trim() || undefined,
          status: formStatus,
        });
        setSuccessMessage(`Added ${trimmedName} to your student roster.`);
      }
      setModalOpen(false);
      setEditingStudent(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save student record."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async (student: StudentProfile) => {
    setActionError(null);
    setSuccessMessage(null);
    try {
      await archiveStudent(student.id);
      setSuccessMessage(`Archived ${student.fullName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not archive student.");
    }
  };

  const handleRestore = async (student: StudentProfile) => {
    setActionError(null);
    setSuccessMessage(null);
    try {
      await restoreStudent(student.id);
      setSuccessMessage(`Restored ${student.fullName} to active status.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not restore student.");
    }
  };

  const handleDelete = async (student: StudentProfile) => {
    setActionError(null);
    setSuccessMessage(null);
    try {
      await deleteStudent(student.id);
      setConfirmDeleteId(null);
      setSuccessMessage(`Deleted ${student.fullName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete student.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <SectionHeader
        kicker="Roster & Profiles"
        title="Student Management"
        description="Create, edit, and manage verified student profiles persisted in Cloud Firestore. Selecting a student sets the active context across all intelligence modules."
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Student</span>
          </button>
        }
      />

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, track, or target goal..."
            className="w-full bg-[#15151C] border border-white/[0.1] rounded-lg pl-10 pr-4 py-2 text-sm text-[#F4F4F6] placeholder:text-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#15151C] border border-white/[0.08] rounded-lg self-start md:self-auto">
          {(["all", "active", "onboarding", "archived"] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? "bg-[#7C3AED] text-white"
                  : "text-[#A1A1AA] hover:text-[#F4F4F6]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {successMessage && (
        <div
          role="status"
          className="border border-emerald-500/25 bg-emerald-500/[0.07] rounded-xl px-5 py-3.5 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 text-sm text-[#F4F4F6]">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionError && <ErrorState title="Action failed" message={actionError} />}

      {loading ? (
        <LoadingState rows={4} label="Loading student roster..." />
      ) : error ? (
        <ErrorState title="Failed to load students" message={error} onRetry={retryLoad} />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students added yet"
          description="Your Cloud Firestore roster is currently empty. Add a student profile to establish active workspace context and start recording academic assessments."
          actionLabel="Add First Student"
          onAction={openCreateModal}
        />
      ) : filteredStudents.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching student profiles"
          description="Adjust your search query or status filter to view existing students."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearchQuery("");
            setStatusFilter("all");
          }}
        />
      ) : (
        <div className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                  <th className="py-3.5 px-5">Student</th>
                  <th className="py-3.5 px-4">Academic Stage</th>
                  <th className="py-3.5 px-4">Target Goal</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredStudents.map((student) => {
                  const isSelected = student.id === selectedStudentId;
                  const isArchived = student.status === "archived";
                  return (
                    <tr
                      key={student.id}
                      className={`transition-colors ${
                        isSelected ? "bg-[#7C3AED]/[0.08]" : "hover:bg-white/[0.02]"
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-[#F4F4F6]">{student.fullName}</p>
                        <p className="text-xs text-[#71717A] mt-0.5">
                          {student.email || "No email provided"}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-[#A1A1AA]">
                        <span>{student.academicLevel}</span>
                        {student.majorOrTrack && (
                          <span className="text-[#71717A]"> · {student.majorOrTrack}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#A1A1AA] max-w-[240px] truncate">
                        {student.targetGoal || "Not specified"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium capitalize ${
                            student.status === "active"
                              ? "text-[#A78BFA]"
                              : student.status === "onboarding"
                                ? "text-[#D4AF37]"
                                : "text-[#71717A]"
                          }`}
                        >
                          {student.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentId(student.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              isSelected
                                ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                : "bg-white/[0.05] hover:bg-white/[0.09] text-[#A1A1AA] hover:text-[#F4F4F6]"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 text-[#D4AF37]" />}
                            <span>{isSelected ? "Selected" : "Select"}</span>
                          </button>

                          {!isArchived ? (
                            <button
                              type="button"
                              onClick={() => openEditModal(student)}
                              title="Edit student"
                              aria-label={`Edit ${student.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#A78BFA]" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRestore(student)}
                              title="Restore archived student to edit"
                              aria-label={`Restore ${student.fullName}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                          )}

                          {!isArchived && (
                            <button
                              type="button"
                              onClick={() => void handleArchive(student)}
                              title="Archive student"
                              aria-label={`Archive ${student.fullName}`}
                              className="p-1.5 rounded-md text-[#71717A] hover:text-[#D4AF37] hover:bg-white/[0.06] transition-colors cursor-pointer"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}

                          {confirmDeleteId === student.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDelete(student)}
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
                              onClick={() => setConfirmDeleteId(student.id)}
                              title="Delete student"
                              aria-label={`Delete ${student.fullName}`}
                              className="p-1.5 rounded-md text-[#71717A] hover:text-red-400 hover:bg-white/[0.06] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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
        </div>
      )}

      {/* Create / Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-lg bg-[#15151C] border border-white/[0.1] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <h2 id="student-modal-title" className="text-lg font-semibold text-[#F4F4F6]">
                  {modalMode === "edit" ? "Edit Student Profile" : "Add Student Profile"}
                </h2>
                {modalMode === "edit" && editingStudent && (
                  <p className="text-xs text-[#71717A] mt-0.5 font-mono-tabular">
                    ID: {editingStudent.id}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && <ErrorState title="Validation error" message={formError} />}

            <form onSubmit={handleSubmitStudent} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.STUDENT_NAME_MAX}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter student full name"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Academic Level *
                  </label>
                  <select
                    value={academicLevel}
                    onChange={(e) => setAcademicLevel(e.target.value as AcademicLevel)}
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    {ACADEMIC_LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) =>
                      setFormStatus(e.target.value as "active" | "onboarding")
                    }
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    <option value="active">Active</option>
                    <option value="onboarding">Onboarding</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Major or Track
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.MAJOR_MAX}
                  value={majorOrTrack}
                  onChange={(e) => setMajorOrTrack(e.target.value)}
                  placeholder="e.g. Computer Science, Data Analytics"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Target Career or Admission Goal
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.TARGET_GOAL_MAX}
                  value={targetGoal}
                  onChange={(e) => setTargetGoal(e.target.value)}
                  placeholder="e.g. ML Engineering Internship / M.S. in AI"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Email (optional)
                </label>
                <input
                  type="email"
                  maxLength={VALIDATION_LIMITS.EMAIL_MAX}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@institution.edu"
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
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
                    : modalMode === "edit"
                      ? "Save Changes"
                      : "Save Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}

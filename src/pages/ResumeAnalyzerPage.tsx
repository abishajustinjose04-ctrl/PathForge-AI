import {
  Eye,
  FileSearch,
  FileText,
  FileUp,
  Loader2,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { ResumeAnalysisView } from "../components/resume/ResumeAnalysisView";
import { CustomSelect } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useNotifications } from "../contexts/NotificationContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import {
  analyzeResumeFile,
  MAX_RESUME_UPLOAD_BYTES,
  ResumeApiError,
} from "../lib/api";
import type { ResumeAnalyzeResponse, StudentResumeAnalysis } from "../types/domain";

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

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateClientResumeFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
    return `Unsupported file "${file.name}". Only PDF (.pdf) and Word (.docx) documents are supported.`;
  }
  if (file.size === 0) {
    return `The selected file "${file.name}" is empty (0 bytes).`;
  }
  if (file.size > MAX_RESUME_UPLOAD_BYTES) {
    return `"${file.name}" (${formatFileSize(file.size)}) exceeds the 5 MB file size limit.`;
  }
  return null;
}

function describeResumeError(err: unknown): {
  title: string;
  message: string;
  retryable: boolean;
} {
  if (err instanceof ResumeApiError) {
    switch (err.code) {
      case "RATE_LIMITED":
        return {
          title: "Rate Limit or Quota Exceeded (429)",
          message: err.message,
          retryable: true,
        };
      case "SERVICE_UNAVAILABLE":
        return {
          title: "Gemini AI Temporarily Unavailable (503)",
          message: err.message,
          retryable: true,
        };
      case "TIMEOUT":
        return {
          title: "Resume Analysis Timed Out (504)",
          message: err.message,
          retryable: true,
        };
      case "GATEWAY_ERROR":
        return {
          title: "AI Gateway Error (502)",
          message: err.message,
          retryable: true,
        };
      case "AUTH_ERROR":
        return {
          title: "Authentication Required",
          message: err.message,
          retryable: false,
        };
      case "UNPROCESSABLE_DOCUMENT":
      case "PAYLOAD_TOO_LARGE":
      case "VALIDATION_ERROR":
        return {
          title: "Document Validation Issue",
          message: err.message,
          retryable: false,
        };
      case "NETWORK_ERROR":
        return {
          title: "Network Connection Error",
          message: err.message,
          retryable: true,
        };
      default:
        return {
          title: "Resume Analysis Error",
          message: err.message,
          retryable: err.retryable,
        };
    }
  }

  return {
    title: "Resume Upload or Analysis Error",
    message:
      err instanceof Error ? err.message : "Failed to extract or analyze resume.",
    retryable: true,
  };
}

export function ResumeAnalyzerPage() {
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
    getAnalysesForStudent,
    loading: analysesLoading,
    error: analysesError,
    saveAnalysis,
    deleteAnalysis,
    retryLoad: retryAnalyses,
  } = useResumeAnalyses();

  const { notifySuccess, notifyWarning, notifyError } = useNotifications();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inFlightRef = useRef(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [uploadStage, setUploadStage] = useState<
    "idle" | "uploading" | "analyzing" | "saving"
  >("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [analyzingElapsedSec, setAnalyzingElapsedSec] = useState(0);

  const [inspectedAnalysisId, setInspectedAnalysisId] = useState<string | null>(null);
  const [unsavedFallbackResult, setUnsavedFallbackResult] =
    useState<ResumeAnalyzeResponse | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<{
    title: string;
    message: string;
    retryable: boolean;
  } | null>(null);

  useEffect(() => {
    if (uploadStage !== "analyzing") {
      setAnalyzingElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setAnalyzingElapsedSec((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [uploadStage]);

  const studentAnalyses = useMemo(
    () => getAnalysesForStudent(selectedStudentId),
    [getAnalysesForStudent, selectedStudentId]
  );

  const activeSavedAnalysis: StudentResumeAnalysis | null = useMemo(() => {
    if (inspectedAnalysisId) {
      const found = studentAnalyses.find((a) => a.id === inspectedAnalysisId);
      if (found) return found;
    }
    return studentAnalyses[0] ?? null;
  }, [inspectedAnalysisId, studentAnalyses]);

  const handleFilePicked = (file: File | undefined) => {
    setUploadError(null);
    if (!file) return;

    const validationError = validateClientResumeFile(file);
    if (validationError) {
      setSelectedFile(null);
      setUploadError({
        title: "Invalid Resume File",
        message: validationError,
        retryable: false,
      });
      notifyError(validationError, "Invalid File");
      return;
    }
    setSelectedFile(file);
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    handleFilePicked(file);
    e.target.value = "";
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePicked(file);
  };

  const handleAnalyzeSubmit = async () => {
    if (!selectedStudent || !selectedFile || inFlightRef.current) return;

    const validationError = validateClientResumeFile(selectedFile);
    if (validationError) {
      setUploadError({
        title: "Invalid Resume File",
        message: validationError,
        retryable: false,
      });
      notifyError(validationError, "Invalid File");
      return;
    }

    inFlightRef.current = true;
    setUploadError(null);
    setUnsavedFallbackResult(null);
    setUploadProgress(0);
    setAnalyzingElapsedSec(0);
    setUploadStage("uploading");

    let analyzeResponse: ResumeAnalyzeResponse;
    try {
      const studentContext = [
        selectedStudent.academicLevel,
        selectedStudent.majorOrTrack,
        selectedStudent.targetGoal ? `Goal: ${selectedStudent.targetGoal}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      analyzeResponse = await analyzeResumeFile({
        file: selectedFile,
        targetRole: targetRole.trim() || selectedStudent.targetGoal || undefined,
        studentContext,
        onUploadProgress: (pct) => {
          setUploadProgress(pct);
          if (pct >= 100) {
            setUploadStage((cur) => (cur === "uploading" ? "analyzing" : cur));
          }
        },
      });
    } catch (err) {
      inFlightRef.current = false;
      setUploadStage("idle");
      setUploadProgress(0);
      const detail = describeResumeError(err);
      setUploadError(detail);
      notifyError(detail.message, detail.title);
      return;
    }

    setUploadStage("saving");
    try {
      const newId = await saveAnalysis(selectedStudent.id, {
        fileName: analyzeResponse.fileName,
        fileType: analyzeResponse.fileType,
        fileSizeBytes: analyzeResponse.fileSizeBytes,
        extractedCharCount: analyzeResponse.extractedCharCount,
        targetRole: targetRole.trim() || selectedStudent.targetGoal || undefined,
        analysis: analyzeResponse.analysis,
      });
      setInspectedAnalysisId(newId);
      setSelectedFile(null);
      notifySuccess(
        `Analyzed "${analyzeResponse.fileName}" and saved under ${selectedStudent.fullName}.`,
        "Resume Analyzed"
      );
    } catch (err) {
      // Show extracted analysis even if Firestore write failed so user work isn't lost
      setUnsavedFallbackResult(analyzeResponse);
      const msg =
        err instanceof Error
          ? `Resume was analyzed, but saving to Firestore failed: ${err.message}`
          : "Resume was analyzed, but saving to Firestore failed.";
      setUploadError({
        title: "Saved Preview Only",
        message: msg,
        retryable: false,
      });
      notifyWarning(msg, "Preview Only (Save Failed)");
    } finally {
      inFlightRef.current = false;
      setUploadStage("idle");
      setUploadProgress(0);
    }
  };

  const handleDeleteSavedAnalysis = async (item: StudentResumeAnalysis) => {
    setUploadError(null);
    try {
      await deleteAnalysis(item.studentId, item.id);
      if (inspectedAnalysisId === item.id) {
        setInspectedAnalysisId(null);
      }
      setConfirmDeleteId(null);
      notifySuccess(`Removed resume analysis "${item.fileName}".`, "Analysis Removed");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to delete resume analysis.";
      setUploadError({
        title: "Delete Failed",
        message,
        retryable: false,
      });
      notifyError(message, "Delete Failed");
    }
  };

  const loading = studentsLoading || analysesLoading;
  const loadError = studentsError || analysesError;
  const busy = uploadStage !== "idle";

  const activeStageLabel =
    uploadStage === "uploading"
      ? "Uploading document to server..."
      : uploadStage === "analyzing"
        ? analyzingElapsedSec < 2
          ? "Extracting text from document..."
          : analyzingElapsedSec < 18
            ? "Analyzing skills, projects & structure with Gemini AI..."
            : "Finalizing structured resume extraction..."
        : "Saving analysis to Firestore...";

  const activeStageProgress =
    uploadStage === "uploading"
      ? Math.max(8, Math.round(uploadProgress * 0.22))
      : uploadStage === "analyzing"
        ? Math.min(92, Math.round(28 + 64 * (1 - Math.exp(-analyzingElapsedSec / 14))))
        : 97;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      <SectionHeader
        kicker="Document Intelligence"
        title="Resume Analyzer"
        description="Upload student PDF or DOCX resumes for server-side text extraction, grounded skill evidence mapping, project phrasing improvements, and Firestore history tracking."
      />

      {uploadError && (
        <ErrorState
          title={uploadError.title}
          message={uploadError.message}
          onRetry={
            uploadError.retryable && selectedFile && selectedStudent && !busy
              ? () => void handleAnalyzeSubmit()
              : undefined
          }
        />
      )}

      {loading ? (
        <LoadingState rows={4} label="Loading student profiles and resume history..." />
      ) : loadError ? (
        <ErrorState
          title="Could not load resume workspace"
          message={loadError}
          onRetry={() => {
            retryStudents();
            retryAnalyses();
          }}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student profiles found"
          description="Create a student profile in Student Management before uploading and associating resume analyses."
          actionLabel="Go to Student Management"
          onAction={() => {
            navigate("/students");
          }}
        />
      ) : (
        <div className="space-y-8">
          {/* Active Student Selector Bar */}
          <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#A1A1AA]">Associated Student Profile</p>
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
                  id="resume-student-select-label"
                  htmlFor="resume-student-select"
                  className="text-xs text-[#A1A1AA] whitespace-nowrap shrink-0"
                >
                  Switch Student:
                </label>
                <CustomSelect
                  id="resume-student-select"
                  labelledBy="resume-student-select-label"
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
                    setInspectedAnalysisId(null);
                    setUnsavedFallbackResult(null);
                    setUploadError(null);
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

          {/* Upload & Analysis Configuration */}
          <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
              <div>
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  Upload Resume Document
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Supports text-based PDF (.pdf) and Word (.docx) files up to 5 MB. Scanned PDFs
                  requiring OCR are detected and flagged cleanly.
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-[#71717A]">
                Max 5 MB · PDF / DOCX
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Dropzone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !busy && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !busy) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                aria-label="Upload PDF or DOCX resume file"
                className={`lg:col-span-7 rounded-xl border border-dashed p-6 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                  isDragging
                    ? "border-[#7C3AED] bg-[#7C3AED]/10"
                    : selectedFile
                      ? "border-[#D4AF37]/50 bg-[#0E0E12]"
                      : "border-white/[0.15] hover:border-[#7C3AED]/60 bg-[#0E0E12]/70"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center mx-auto">
                      <FileText className="w-5 h-5 text-[#D4AF37]" />
                    </div>
                    <p className="text-sm font-medium text-[#F4F4F6] break-all">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs font-mono-tabular text-[#A1A1AA]">
                      {formatFileSize(selectedFile.size)} · Ready to extract and analyze
                    </p>
                    {!busy && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFile(null);
                        }}
                        className="text-xs text-[#A78BFA] hover:underline pt-1 cursor-pointer"
                      >
                        Choose a different file
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center mx-auto">
                      <FileUp className="w-5 h-5 text-[#A78BFA]" />
                    </div>
                    <p className="text-sm font-medium text-[#F4F4F6]">
                      Drag and drop a resume here, or click to browse
                    </p>
                    <p className="text-xs text-[#71717A]">
                      Accepted formats: .pdf, .docx · Maximum file size: 5 MB
                    </p>
                  </div>
                )}
              </div>

              {/* Options + Action */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-[#0E0E12] border border-white/[0.08] rounded-xl p-5">
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="target-role-input"
                      className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                    >
                      Target Role / Career Focus (Optional)
                    </label>
                    <input
                      id="target-role-input"
                      type="text"
                      maxLength={160}
                      disabled={busy}
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder={
                        selectedStudent?.targetGoal ||
                        "e.g., Backend Software Engineer Intern"
                      }
                      className="w-full bg-[#15151C] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] placeholder-[#52525B] focus:outline-none focus:border-[#7C3AED]"
                    />
                    <p className="text-[11px] text-[#71717A] mt-1.5">
                      Used to identify underrepresented skills relevant to this goal without
                      fabricating experience.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  {busy && (
                    <div className="space-y-1.5" role="status" aria-live="polite">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#E4E4E7] flex items-center gap-1.5 min-w-0">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A78BFA] shrink-0" />
                          <span className="truncate">{activeStageLabel}</span>
                        </span>
                        <span className="font-mono-tabular text-[#D4AF37] shrink-0">
                          {uploadStage === "analyzing"
                            ? `${analyzingElapsedSec}s · ${activeStageProgress}%`
                            : `${activeStageProgress}%`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#7C3AED] transition-all duration-300"
                          style={{ width: `${activeStageProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!selectedFile || !selectedStudent || busy}
                    onClick={() => void handleAnalyzeSubmit()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    <FileSearch className="w-4 h-4" />
                    <span>
                      {busy
                        ? "Analyzing Resume..."
                        : `Analyze & Save for ${selectedStudent?.fullName ?? "Student"}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Active Analysis Dashboard */}
          {unsavedFallbackResult ? (
            <ResumeAnalysisView
              fileName={unsavedFallbackResult.fileName}
              fileType={unsavedFallbackResult.fileType}
              fileSizeBytes={unsavedFallbackResult.fileSizeBytes}
              extractedCharCount={unsavedFallbackResult.extractedCharCount}
              targetRole={targetRole.trim() || selectedStudent?.targetGoal}
              createdAtLabel="Unsaved preview"
              analysis={unsavedFallbackResult.analysis}
            />
          ) : activeSavedAnalysis ? (
            <ResumeAnalysisView
              fileName={activeSavedAnalysis.fileName}
              fileType={activeSavedAnalysis.fileType}
              fileSizeBytes={activeSavedAnalysis.fileSizeBytes}
              extractedCharCount={activeSavedAnalysis.extractedCharCount}
              targetRole={activeSavedAnalysis.targetRole}
              createdAtLabel={formatTimestamp(
                activeSavedAnalysis.createdAt?.toMillis?.()
              )}
              analysis={activeSavedAnalysis}
            />
          ) : (
            <EmptyState
              icon={FileSearch}
              title={`No resume analyses saved for ${selectedStudent?.fullName ?? "this student"}`}
              description="Upload a text-based PDF or DOCX resume above to extract structured education, skills with evidence, project bullet improvements, and missing information."
              secondaryNote="Saved analyses remain attached to the selected student profile and feed extracted skills directly into Career Recommendations."
            />
          )}

          {/* Previous Resume Analyses History */}
          {studentAnalyses.length > 0 && (
            <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#F4F4F6]">
                    Saved Resume Analyses ({selectedStudent?.fullName})
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Inspect previous revisions or compare skill extraction across uploads
                  </p>
                </div>
                <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                  {studentAnalyses.length} saved
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                      <th className="py-3 px-5">Document</th>
                      <th className="py-3 px-4">Target Role</th>
                      <th className="py-3 px-4 text-right">Skills</th>
                      <th className="py-3 px-4 text-right">Size</th>
                      <th className="py-3 px-4">Analyzed</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-sm">
                    {studentAnalyses.map((item) => {
                      const isInspecting =
                        !unsavedFallbackResult && activeSavedAnalysis?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors ${
                            isInspecting ? "bg-[#7C3AED]/[0.08]" : "hover:bg-white/[0.02]"
                          }`}
                        >
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                              <span className="font-medium text-[#F4F4F6] truncate max-w-[240px]">
                                {item.fileName}
                              </span>
                              <span className="text-[11px] font-mono-tabular uppercase text-[#71717A]">
                                {item.fileType}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                            {item.targetRole || "General review"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#F4F4F6]">
                            {item.flatSkills?.length ?? 0}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#A1A1AA]">
                            {formatFileSize(item.fileSizeBytes)}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#A1A1AA] font-mono-tabular whitespace-nowrap">
                            {formatTimestamp(item.createdAt?.toMillis?.())}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setUnsavedFallbackResult(null);
                                  setInspectedAnalysisId(item.id);
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                                  isInspecting
                                    ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                    : "bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F4F4F6]"
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isInspecting ? "Viewing" : "Inspect"}</span>
                              </button>

                              {confirmDeleteId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteSavedAnalysis(item)}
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
                                  aria-label={`Delete analysis ${item.fileName}`}
                                  title="Delete analysis"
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
          )}
        </div>
      )}
    </motion.div>
  );
}

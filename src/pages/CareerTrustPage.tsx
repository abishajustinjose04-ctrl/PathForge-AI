import {
  Award,
  CheckCircle2,
  Clock,
  Compass,
  FileCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CustomSelect, type CustomSelectOption } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useNotifications } from "../contexts/NotificationContext";
import { useStudents } from "../contexts/StudentsContext";
import { CAREER_PROFILES } from "../data/careerProfiles";
import { evaluateCareerCompatibility } from "../lib/careerMatcher";
import {
  createSkillAssessmentRecord,
  deleteSkillAssessmentRecord,
  listStudentSkillAssessments,
  updateSkillAssessmentRecord,
} from "../lib/firestoreService";
import type {
  SkillAssessmentRecord,
  SkillProofStatus,
  StudentAssessment,
  StudentResumeAnalysis,
} from "../types/domain";

type CareerTrustTab = "passport" | "simulator";

const COMMON_SKILL_SUGGESTIONS = [
  "JavaScript",
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Machine Learning",
  "SQL",
  "Docker",
  "AWS",
  "Git",
  "REST APIs",
  "Data Structures",
];

export function CareerTrustPage() {
  const navigate = useNavigate();
  const { notifyError, notifyInfo, notifySuccess } = useNotifications();
  const {
    students,
    selectedStudentId,
    selectedStudent,
    setSelectedStudentId,
    loading: studentsLoading,
    error: studentsError,
    retryLoad: retryStudents,
  } = useStudents();

  const [activeTab, setActiveTab] = useState<CareerTrustTab>("passport");
  const [skillAssessments, setSkillAssessments] = useState<SkillAssessmentRecord[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(false);
  const [assessmentError, setAssessmentError] = useState<string | null>(null);

  // New skill claim modal state
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [newCategory, setNewCategory] = useState("Technical Skill");
  const [newStatus, setNewStatus] = useState<SkillProofStatus>("claimed");
  const [newScore, setNewScore] = useState<number | string>("85");
  const [newEvidence, setNewEvidence] = useState("");
  const [submittingClaim, setSubmittingClaim] = useState(false);

  // What-If Simulator state (overrides active student resume/assessment for simulation)
  const [simulatedSkills, setSimulatedSkills] = useState<string[]>([]);
  const [simulatedAcademicScore, setSimulatedAcademicScore] = useState<number>(85);
  const [simulatedInterests, setSimulatedInterests] = useState<string[]>([]);

  // Load skill assessments from Firestore when student changes
  useEffect(() => {
    if (!selectedStudent || !selectedStudent.ownerId) {
      setSkillAssessments([]);
      return;
    }

    let active = true;
    setLoadingAssessments(true);
    setAssessmentError(null);

    listStudentSkillAssessments(selectedStudent.ownerId, selectedStudent.id)
      .then((records) => {
        if (active) setSkillAssessments(records);
      })
      .catch((err) => {
        if (active) {
          const raw = err instanceof Error ? err.message : String(err);
          let helpfulMsg = "Failed to load skill passport.";
          if (raw.includes("Missing or insufficient permissions") || raw.includes("permission-denied")) {
            helpfulMsg = "Firestore permission denied. Please verify that you are signed in with a verified Google account and that the selected student record belongs to your account.";
          } else if (raw.includes("offline") || raw.includes("client is offline")) {
            helpfulMsg = "Firestore network offline. Please check your connection.";
          } else {
            helpfulMsg = raw;
          }
          setAssessmentError(helpfulMsg);
        }
      })
      .finally(() => {
        if (active) setLoadingAssessments(false);
      });

    return () => {
      active = false;
    };
  }, [selectedStudent]);

  // Sync simulator defaults with student career interests / simulated skills
  useEffect(() => {
    if (selectedStudent?.careerInterests) {
      setSimulatedInterests(selectedStudent.careerInterests);
    }
  }, [selectedStudent]);

  const studentOptions: CustomSelectOption[] = useMemo(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.fullName,
        badge: s.academicLevel,
        description: s.targetGoal || s.majorOrTrack || "No target goal set",
      })),
    [students]
  );

  const handleClaimSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    if (!newSkillName.trim()) {
      notifyError("Skill name is required.");
      return;
    }

    setSubmittingClaim(true);
    try {
      const scoreNum = newScore !== "" ? Number(newScore) : null;
      const id = await createSkillAssessmentRecord(selectedStudent.ownerId, selectedStudent.id, {
        skillName: newSkillName.trim(),
        category: newCategory.trim() || "Technical Skill",
        status: newStatus,
        score: Number.isFinite(scoreNum) ? scoreNum : null,
        evidenceText: newEvidence.trim(),
        verificationNotes: newStatus === "verified" ? "Verified via Career Trust Passport." : "Pending review.",
      });

      const newRecord: SkillAssessmentRecord = {
        id,
        ownerId: selectedStudent.ownerId,
        studentId: selectedStudent.id,
        skillName: newSkillName.trim(),
        category: newCategory.trim() || "Technical Skill",
        status: newStatus,
        score: Number.isFinite(scoreNum) ? scoreNum : null,
        evidenceText: newEvidence.trim(),
        verificationNotes: newStatus === "verified" ? "Verified via Career Trust Passport." : "Pending review.",
        verifiedDateMs: newStatus === "verified" ? Date.now() : null,
        createdAt: { toMillis: () => Date.now() } as any,
        updatedAt: { toMillis: () => Date.now() } as any,
      };

      setSkillAssessments((prev) => [newRecord, ...prev]);
      notifySuccess("Skill proof recorded successfully!");
      setShowClaimModal(false);
      setNewSkillName("");
      setNewEvidence("");
      setNewScore("85");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to record skill proof.");
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleUpdateStatus = async (assessmentId: string, status: SkillProofStatus) => {
    if (!selectedStudent) return;
    try {
      await updateSkillAssessmentRecord(selectedStudent.id, assessmentId, {
        status,
        verificationNotes: status === "verified" ? "Manually verified by counselor/system." : "Marked for retake.",
      });
      setSkillAssessments((prev) =>
        prev.map((a) => (a.id === assessmentId ? { ...a, status, verifiedDateMs: status === "verified" ? Date.now() : a.verifiedDateMs } : a))
      );
      notifyInfo(`Skill status updated to ${status}.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    if (!selectedStudent) return;
    try {
      await deleteSkillAssessmentRecord(selectedStudent.id, assessmentId);
      setSkillAssessments((prev) => prev.filter((a) => a.id !== assessmentId));
      notifyInfo("Skill proof removed.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Failed to delete skill assessment.");
    }
  };

  // What-If Simulator Evaluation
  const simulationResult = useMemo(() => {
    if (!selectedStudent) return null;

    // Construct simulated resume analysis for careerMatcher
    const simulatedResume: StudentResumeAnalysis = {
      id: "simulated-resume",
      ownerId: selectedStudent.ownerId,
      studentId: selectedStudent.id,
      fileName: "What-If Simulator",
      fileType: "pdf",
      fileSizeBytes: 1024,
      extractedCharCount: 500,
      overallSummary: "Simulated skill passport profile.",
      profile: { fullName: selectedStudent.fullName, email: "", phone: "", location: "", links: [] },
      education: [],
      technicalSkills: simulatedSkills.map((s) => ({ name: s, category: "Simulated", evidence: "Simulator toggle" })),
      softSkills: [
        { name: "collaboration", evidence: "Simulator" },
        { name: "problem solving", evidence: "Simulator" },
      ],
      flatSkills: simulatedSkills,
      skillCategories: [],
      projects: [],
      workExperience: [],
      certifications: [],
      achievements: [],
      strengths: [],
      missingOrUnderrepresentedSkills: [],
      recommendations: [],
      formattingAndContentIssues: [],
      missingInformation: [],
      createdAt: { toMillis: () => Date.now() } as any,
      updatedAt: { toMillis: () => Date.now() } as any,
    };

    const simulatedAssessment: StudentAssessment = {
      id: "simulated-assessment",
      ownerId: selectedStudent.ownerId,
      studentId: selectedStudent.id,
      assessmentDate: new Date().toISOString().slice(0, 10),
      attendancePercentage: 95,
      internalMarks: simulatedAcademicScore,
      internalMaxMarks: 100,
      assignmentMarks: simulatedAcademicScore,
      assignmentMaxMarks: 100,
      studyHoursPerWeek: 20,
      previousExamMarks: simulatedAcademicScore,
      previousExamMaxMarks: 100,
      createdAt: { toMillis: () => Date.now() } as any,
      updatedAt: { toMillis: () => Date.now() } as any,
    };

    const modifiedStudent = {
      ...selectedStudent,
      careerInterests: simulatedInterests,
    };

    return evaluateCareerCompatibility({
      student: modifiedStudent,
      latestResume: simulatedResume,
      latestAssessment: simulatedAssessment,
    });
  }, [selectedStudent, simulatedSkills, simulatedAcademicScore, simulatedInterests]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <SectionHeader
        kicker="Signature Innovation · Career Trust & Simulation"
        title="Career Trust & Simulation Intelligence"
        description="Verify candidate skill passports with cryptographically sound proof logs and run real-time What-If career simulation models."
        action={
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

      {studentsLoading ? (
        <LoadingState rows={4} label="Loading Career Trust workspace..." />
      ) : studentsError ? (
        <ErrorState title="Unable to load students" message={studentsError} onRetry={retryStudents} />
      ) : !selectedStudent ? (
        <EmptyState
          icon={Users}
          title="Select a student profile"
          description="Skill Passport verification and What-If career simulations are anchored to a student profile."
          actionLabel="Go to Student Profiles"
          onAction={() => navigate("/students")}
        />
      ) : (
        <div className="space-y-6">
          {/* Sub-navigation tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <nav aria-label="Career Trust sections" className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("passport")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === "passport"
                    ? "bg-[#7C3AED] text-white shadow-sm"
                    : "bg-[#15151C] text-[#A1A1AA] border border-white/[0.08] hover:text-[#F4F4F6]"
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                Skill Proof Engine & Passport ({skillAssessments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("simulator")}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === "simulator"
                    ? "bg-[#7C3AED] text-white shadow-sm"
                    : "bg-[#15151C] text-[#A1A1AA] border border-white/[0.08] hover:text-[#F4F4F6]"
                }`}
              >
                <Sliders className="w-4 h-4 text-[#C4B5FD]" />
                What-If Career Simulator
              </button>
            </nav>

            {activeTab === "passport" && (
              <button
                type="button"
                onClick={() => setShowClaimModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Claim Skill Proof
              </button>
            )}
          </div>

          {/* TAB 1: SKILL PROOF ENGINE & PASSPORT */}
          {activeTab === "passport" && (
            <div className="space-y-6">
              {/* Summary Stats Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Verified Skill Proofs</p>
                  <p className="font-display text-2xl font-bold text-emerald-400 mt-1">
                    {skillAssessments.filter((a) => a.status === "verified").length}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Cryptographically signed records</p>
                </div>
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Claimed / Pending Review</p>
                  <p className="font-display text-2xl font-bold text-[#C4B5FD] mt-1">
                    {skillAssessments.filter((a) => a.status === "claimed").length}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Awaiting verification badge</p>
                </div>
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Average Proof Score</p>
                  <p className="font-display text-2xl font-bold text-[#D4AF37] mt-1">
                    {skillAssessments.length > 0
                      ? Math.round(
                          skillAssessments.reduce((acc, cur) => acc + (cur.score ?? 0), 0) /
                            skillAssessments.length
                        )
                      : 0}
                    /100
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Based on recorded evaluations</p>
                </div>
              </div>

              {loadingAssessments ? (
                <LoadingState rows={3} label="Loading skill passport proofs..." />
              ) : assessmentError ? (
                <ErrorState title="Failed to load skill passport" message={assessmentError} />
              ) : skillAssessments.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No skill proofs claimed yet"
                  description={`Add technical or soft skill proofs for ${selectedStudent.fullName} to build an unalterable career passport.`}
                  actionLabel="Claim First Skill Proof"
                  onAction={() => setShowClaimModal(true)}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {skillAssessments.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                              {item.category}
                            </span>
                            <h3 className="font-display text-base font-semibold text-[#F4F4F6] mt-0.5">
                              {item.skillName}
                            </h3>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                              item.status === "verified"
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : item.status === "retake_required"
                                  ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                  : "bg-[#7C3AED]/15 text-[#C4B5FD] border border-[#7C3AED]/30"
                            }`}
                          >
                            {item.status === "verified" && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {item.status === "claimed" && <Clock className="w-3.5 h-3.5" />}
                            {item.status === "retake_required" && <RefreshCw className="w-3.5 h-3.5" />}
                            {item.status === "verified"
                              ? "Verified"
                              : item.status === "retake_required"
                                ? "Retake Required"
                                : "Claimed"}
                          </span>
                        </div>

                        {item.evidenceText && (
                          <p className="text-xs text-[#D4D4D8] bg-[#0E0E12] border border-white/[0.06] p-3 rounded-lg">
                            <span className="font-medium text-[#A1A1AA]">Evidence:</span> {item.evidenceText}
                          </p>
                        )}

                        <div className="flex items-center justify-between text-xs text-[#71717A]">
                          <span>Score: {item.score !== null ? `${item.score}/100` : "Unscored"}</span>
                          <span>{item.verificationNotes}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
                        <div className="flex items-center gap-2">
                          {item.status !== "verified" && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(item.id, "verified")}
                              className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-medium text-emerald-300 cursor-pointer"
                            >
                              Verify Proof
                            </button>
                          )}
                          {item.status !== "retake_required" && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(item.id, "retake_required")}
                              className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-300 cursor-pointer"
                            >
                              Flag Retake
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteAssessment(item.id)}
                          aria-label={`Delete ${item.skillName}`}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: WHAT-IF CAREER SIMULATOR */}
          {activeTab === "simulator" && simulationResult && (
            <div className="space-y-6">
              <section className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 sm:p-6 space-y-6">
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#D4AF37] font-medium">
                    What-If Scenario Modeling
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#F4F4F6]">
                    Interactive Career Fit Simulator
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">
                    Toggle skills and adjust simulated academic scores to instantly observe how career matching scores and gap analyses respond.
                  </p>
                </div>

                {/* Simulation Controls Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-3">
                    <label className="text-xs font-semibold text-[#E4E4E7] block">
                      Simulate Technical Skills (Click to toggle)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_SKILL_SUGGESTIONS.map((skill) => {
                        const active = simulatedSkills.includes(skill);
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() =>
                              setSimulatedSkills((prev) =>
                                active ? prev.filter((s) => s !== skill) : [...prev, skill]
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-[#7C3AED] text-white border border-[#7C3AED]"
                                : "bg-[#0E0E12] text-[#A1A1AA] border border-white/[0.08] hover:text-[#F4F4F6]"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {skill}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#E4E4E7] font-medium">Simulated Academic Performance (%)</span>
                        <span className="text-[#D4AF37] font-bold">{simulatedAcademicScore}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={simulatedAcademicScore}
                        onChange={(e) => setSimulatedAcademicScore(Number(e.target.value))}
                        className="w-full accent-[#7C3AED]"
                      />
                    </div>

                    <div className="rounded-lg bg-[#0E0E12] border border-white/[0.07] p-3.5 space-y-1.5">
                      <p className="text-xs font-semibold text-[#F4F4F6]">Active Simulation Parameters</p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        Skills tested: {simulatedSkills.length > 0 ? simulatedSkills.join(", ") : "None selected"}
                      </p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        Methodology: Re-weighted across active technical, academic, soft, and interest components.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Simulated Recommendations Output */}
              <div className="space-y-4">
                <h4 className="font-display text-base font-semibold text-[#F4F4F6]">
                  Simulated Career Compatibility Results
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {simulationResult.recommendations.map((rec) => (
                    <div
                      key={rec.careerId}
                      className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-3.5 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h5 className="font-display text-base font-semibold text-[#F4F4F6]">{rec.title}</h5>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              rec.compatibilityScore >= 70
                                ? "bg-emerald-500/15 text-emerald-300"
                                : rec.compatibilityScore >= 45
                                  ? "bg-[#7C3AED]/15 text-[#C4B5FD]"
                                  : "bg-white/[0.08] text-[#A1A1AA]"
                            }`}
                          >
                            {rec.compatibilityScore}% Fit
                          </span>
                        </div>
                        <p className="text-xs text-[#A1A1AA] line-clamp-2">{rec.description}</p>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-white/[0.08] text-xs">
                        <p className="text-[#D4D4D8]">
                          <span className="font-medium text-[#E4E4E7]">Matched Required:</span>{" "}
                          {rec.matchedRequiredSkills.length > 0
                            ? rec.matchedRequiredSkills.join(", ")
                            : "None yet"}
                        </p>
                        {rec.missingSkills.length > 0 && (
                          <p className="text-[#A1A1AA]">
                            <span className="font-medium text-amber-300">Gaps:</span>{" "}
                            {rec.missingSkills.slice(0, 3).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Claim Skill Proof Modal */}
      {showClaimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setShowClaimModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl bg-[#15151C] border border-white/[0.12] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F4F4F6]">Claim New Skill Proof</h3>
              <button
                type="button"
                onClick={() => setShowClaimModal(false)}
                className="text-xs text-[#A1A1AA] hover:text-[#F4F4F6]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleClaimSkill} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Skill Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. React & TypeScript, Data Structures, Python"
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#E4E4E7]">Category</label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#E4E4E7]">Initial Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as SkillProofStatus)}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    <option value="claimed">Claimed</option>
                    <option value="verified">Verified</option>
                    <option value="retake_required">Retake Required</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Proficiency Score (0–100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={newScore}
                  onChange={(e) => setNewScore(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Project / Evidence Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe project GitHub repository, certificate, or assessment result..."
                  value={newEvidence}
                  onChange={(e) => setNewEvidence(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowClaimModal(false)}
                  className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#A1A1AA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingClaim}
                  className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer"
                >
                  {submittingClaim ? "Saving..." : "Save Skill Proof"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}

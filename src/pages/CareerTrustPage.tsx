import {
  Clock,
  ExternalLink,
  Github,
  Plus,
  ShieldCheck,
  Sliders,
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
import { useAuth } from "../contexts/AuthContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useStudents } from "../contexts/StudentsContext";
import { evaluateCareerCompatibility } from "../lib/careerMatcher";
import type { StudentAssessment, StudentResumeAnalysis } from "../types/domain";

type CareerTrustTab = "passport" | "simulator";
export type SkillClaimStatus = "Claimed" | "Pending Review";

export interface SkillPassportClaim {
  id: string;
  studentId: string;
  skillName: string;
  category: string;
  status: SkillClaimStatus;
  githubRepoUrl?: string;
  certificateUrl?: string;
  evidenceText?: string;
  claimedDateMs: number;
}

const SKILL_CATEGORIES = [
  "Frontend Development",
  "Backend Development",
  "Full Stack Development",
  "Data Science & AI",
  "Database & SQL",
  "Cloud & DevOps",
  "Mobile Development",
  "Algorithms & Data Structures",
  "General Technical",
  "Soft Skills",
] as const;

const COMMON_SIMULATOR_SKILLS = [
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
  "Java",
  "CSS",
];

function formatClaimDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function sanitizeHttpUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return undefined;
}

export function CareerTrustPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notifyInfo, notifySuccess, notifyError } = useNotifications();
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
  const [skillClaims, setSkillClaims] = useState<SkillPassportClaim[]>([]);

  // New skill claim modal state
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [newCategory, setNewCategory] = useState<string>("Frontend Development");
  const [newStatus, setNewStatus] = useState<SkillClaimStatus>("Claimed");
  const [newGithubUrl, setNewGithubUrl] = useState("");
  const [newCertificateUrl, setNewCertificateUrl] = useState("");
  const [newEvidence, setNewEvidence] = useState("");

  // What-If Simulator state
  const [simulatedSkills, setSimulatedSkills] = useState<string[]>([]);
  const [simulatedAcademicScore, setSimulatedAcademicScore] = useState<number>(85);
  const [simulatedInterests, setSimulatedInterests] = useState<string[]>([]);

  // Storage key scoped to authenticated user and active student
  const storageKey = useMemo(() => {
    if (!selectedStudent) return null;
    const uid = user?.uid || "local_user";
    return `pathforge_skill_passport_${uid}_${selectedStudent.id}`;
  }, [user?.uid, selectedStudent]);

  // Load claims from localStorage when active student changes
  useEffect(() => {
    if (!storageKey) {
      setSkillClaims([]);
      return;
    }

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSkillClaims(parsed);
        } else {
          setSkillClaims([]);
        }
      } else {
        setSkillClaims([]);
      }
    } catch (err) {
      console.error("Failed to load skill passport claims:", err);
      setSkillClaims([]);
    }
  }, [storageKey]);

  // Helper to persist claims to localStorage
  const persistClaims = (updatedClaims: SkillPassportClaim[]) => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(updatedClaims));
    } catch (err) {
      console.error("Failed to persist skill claims:", err);
      notifyError("Could not save skill claim to browser local storage.");
    }
  };

  useEffect(() => {
    setSimulatedSkills([]);
    setSimulatedAcademicScore(85);
    setSimulatedInterests(selectedStudent?.careerInterests ?? []);
    setShowClaimModal(false);
    setNewSkillName("");
    setNewCategory("Frontend Development");
    setNewStatus("Claimed");
    setNewGithubUrl("");
    setNewCertificateUrl("");
    setNewEvidence("");
  }, [selectedStudent?.id, selectedStudent?.careerInterests]);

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

  const handleAddClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    if (!newSkillName.trim()) {
      notifyError("Skill name is required.");
      return;
    }

    const rawGithub = newGithubUrl.trim();
    const safeGithub = rawGithub ? sanitizeHttpUrl(rawGithub) : undefined;
    if (rawGithub && !safeGithub) {
      notifyError("GitHub repository URL must start with http:// or https://.");
      return;
    }

    const rawCert = newCertificateUrl.trim();
    const safeCert = rawCert ? sanitizeHttpUrl(rawCert) : undefined;
    if (rawCert && !safeCert) {
      notifyError("Certificate URL must start with http:// or https://.");
      return;
    }

    const claim: SkillPassportClaim = {
      id: `claim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: selectedStudent.id,
      skillName: newSkillName.trim(),
      category: newCategory.trim() || "Technical Skill",
      status: newStatus,
      githubRepoUrl: safeGithub,
      certificateUrl: safeCert,
      evidenceText: newEvidence.trim() || undefined,
      claimedDateMs: Date.now(),
    };

    const updated = [claim, ...skillClaims];
    setSkillClaims(updated);
    persistClaims(updated);
    notifySuccess(`Logged skill claim for "${claim.skillName}".`);

    setShowClaimModal(false);
    setNewSkillName("");
    setNewCategory("Frontend Development");
    setNewStatus("Claimed");
    setNewGithubUrl("");
    setNewCertificateUrl("");
    setNewEvidence("");
  };

  const handleDeleteClaim = (claimId: string, skillName: string) => {
    const updated = skillClaims.filter((c) => c.id !== claimId);
    setSkillClaims(updated);
    persistClaims(updated);
    notifyInfo(`Removed "${skillName}" from Skill Passport.`);
  };

  const handleToggleStatus = (claimId: string, nextStatus: SkillClaimStatus) => {
    const updated = skillClaims.map((c) => (c.id === claimId ? { ...c, status: nextStatus } : c));
    setSkillClaims(updated);
    persistClaims(updated);
    notifyInfo(`Status set to "${nextStatus}".`);
  };

  // What-If Simulator evaluation
  const simulationResult = useMemo(() => {
    if (!selectedStudent) return null;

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

  const claimedCount = useMemo(
    () => skillClaims.filter((c) => c.status === "Claimed").length,
    [skillClaims]
  );
  const pendingReviewCount = useMemo(
    () => skillClaims.filter((c) => c.status === "Pending Review").length,
    [skillClaims]
  );
  const evidenceCount = useMemo(
    () => skillClaims.filter((c) => Boolean(c.githubRepoUrl || c.certificateUrl || c.evidenceText)).length,
    [skillClaims]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <SectionHeader
        kicker="Career Trust & Simulation"
        title="Career Trust & Simulation"
        description="Track student skill claims with authentic project repositories and certificates, and run What-If career compatibility simulations."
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

      <div className="bg-[#15151C]/60 border border-white/[0.06] rounded-lg px-4 py-2.5 flex items-center justify-between text-xs text-[#A1A1AA]">
        <span>Skill Passport claims are saved locally on this device for the selected student.</span>
        <span className="text-[#A78BFA] font-medium">LocalStorage active</span>
      </div>

      {studentsLoading ? (
        <LoadingState rows={4} label="Loading Career Trust workspace..." />
      ) : studentsError ? (
        <ErrorState title="Unable to load students" message={studentsError} onRetry={retryStudents} />
      ) : !selectedStudent ? (
        <EmptyState
          icon={Users}
          title="Select a student profile"
          description="Skill Passport tracking and What-If career simulations are anchored to a student profile."
          actionLabel="Go to Student Profiles"
          onAction={() => navigate("/students")}
        />
      ) : (
        <div className="space-y-6">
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
                Skill Passport ({skillClaims.length})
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
                Add Skill Claim
              </button>
            )}
          </div>

          {/* TAB 1: SKILL PASSPORT */}
          {activeTab === "passport" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Total Skills Logged</p>
                  <p className="font-display text-2xl font-bold text-[#F4F4F6] mt-1">
                    {skillClaims.length}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Recorded in student passport</p>
                </div>
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Claimed</p>
                  <p className="font-display text-2xl font-bold text-[#C4B5FD] mt-1">
                    {claimedCount}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Self-reported by student</p>
                </div>
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Pending Review</p>
                  <p className="font-display text-2xl font-bold text-amber-300 mt-1">
                    {pendingReviewCount}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Submitted for counselor audit</p>
                </div>
                <div className="rounded-xl bg-[#15151C] border border-white/[0.09] p-4">
                  <p className="text-xs text-[#71717A]">Evidence Attached</p>
                  <p className="font-display text-2xl font-bold text-emerald-400 mt-1">
                    {evidenceCount}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">With repository or certificate link</p>
                </div>
              </div>

              {skillClaims.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No skill claims recorded yet"
                  description={`Add technical skills, GitHub project links, and certificate credentials for ${selectedStudent.fullName} to build an authentic portfolio skill passport.`}
                  actionLabel="Add First Skill Claim"
                  onAction={() => setShowClaimModal(true)}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {skillClaims.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#15151C] border border-white/[0.09] p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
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
                              item.status === "Pending Review"
                                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                : "bg-[#7C3AED]/15 text-[#C4B5FD] border border-[#7C3AED]/30"
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {item.status}
                          </span>
                        </div>

                        {item.evidenceText && (
                          <p className="text-xs text-[#D4D4D8] bg-[#0E0E12] border border-white/[0.06] p-3 rounded-lg whitespace-pre-wrap">
                            <span className="font-medium text-[#A1A1AA]">Evidence Description:</span>{" "}
                            {item.evidenceText}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {sanitizeHttpUrl(item.githubRepoUrl) && (
                            <a
                              href={sanitizeHttpUrl(item.githubRepoUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0E0E12] border border-white/[0.08] font-medium text-[#A78BFA] hover:text-[#C4B5FD] hover:border-white/[0.15] transition-colors"
                            >
                              <Github className="w-3.5 h-3.5" />
                              <span>GitHub Repository</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {sanitizeHttpUrl(item.certificateUrl) && (
                            <a
                              href={sanitizeHttpUrl(item.certificateUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0E0E12] border border-white/[0.08] font-medium text-[#D4AF37] hover:text-[#E5C158] hover:border-white/[0.15] transition-colors"
                            >
                              <span>Certificate Credential</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        <div className="text-[11px] text-[#71717A] pt-1">
                          Logged on {formatClaimDate(item.claimedDateMs)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-white/[0.08]">
                        <div className="flex items-center gap-2">
                          {item.status === "Claimed" ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(item.id, "Pending Review")}
                              className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-300 cursor-pointer transition-colors"
                            >
                              Submit for Review
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(item.id, "Claimed")}
                              className="px-2.5 py-1 rounded bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer transition-colors"
                            >
                              Mark as Claimed
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteClaim(item.id, item.skillName)}
                          aria-label={`Delete ${item.skillName}`}
                          className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-[#71717A] hover:text-red-400 cursor-pointer transition-colors"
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
                    Toggle skills and adjust simulated academic scores to observe simulated career compatibility and missing skill gaps.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-3">
                    <label className="text-xs font-semibold text-[#E4E4E7] block">
                      Simulate Technical Skills (Click to toggle)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {COMMON_SIMULATOR_SKILLS.map((skill) => {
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
                        Methodology: Re-weighted across active technical, academic, soft, and interest components using careerMatcher.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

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

      {/* Add Skill Claim Modal */}
      {showClaimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setShowClaimModal(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl bg-[#15151C] border border-white/[0.12] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F4F4F6]">Add Skill Passport Claim</h3>
              <button
                type="button"
                onClick={() => setShowClaimModal(false)}
                className="text-xs text-[#A1A1AA] hover:text-[#F4F4F6]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddClaim} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Skill Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. React, TypeScript, Python, Docker, SQL"
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#E4E4E7]">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    {SKILL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#E4E4E7]">Initial Status</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as SkillClaimStatus)}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    <option value="Claimed">Claimed</option>
                    <option value="Pending Review">Pending Review</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">GitHub Project URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://github.com/username/project"
                  value={newGithubUrl}
                  onChange={(e) => setNewGithubUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Certificate URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://coursera.org/verify/... or certificate link"
                  value={newCertificateUrl}
                  onChange={(e) => setNewCertificateUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#E4E4E7]">Supporting Evidence Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe projects built, key libraries used, coursework, or practical experience..."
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
                  className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-semibold text-white cursor-pointer"
                >
                  Save Skill Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}

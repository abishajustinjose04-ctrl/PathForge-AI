import {
  ArrowRight,
  BookOpen,
  Bot,
  Calculator,
  CheckSquare,
  Compass,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdmissionChatPanel } from "../components/admission/AdmissionChatPanel";
import { AdmissionFaqPanel } from "../components/admission/AdmissionFaqPanel";
import { CourseExplorerPanel } from "../components/admission/CourseExplorerPanel";
import { DocumentChecklistPanel } from "../components/admission/DocumentChecklistPanel";
import { EligibilityCheckerPanel } from "../components/admission/EligibilityCheckerPanel";
import { CustomSelect, type CustomSelectOption } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useAdmissionAssistant } from "../contexts/AdmissionAssistantContext";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useAuth } from "../contexts/AuthContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import { ADMISSION_FAQ_ITEMS, SAMPLE_ADMISSION_COURSES } from "../data/admissionData";
import { computeChecklistStats } from "../lib/admissionEngine";
import { fetchServerHealth } from "../lib/api";
import { evaluateAcademicPerformance } from "../lib/performanceCalculator";

type AdmissionWorkspaceTab =
  | "overview"
  | "chat"
  | "eligibility"
  | "courses"
  | "documents"
  | "faqs";

const WORKSPACE_TABS: {
  id: AdmissionWorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "chat", label: "AI Chat", icon: MessageSquare },
  { id: "eligibility", label: "Eligibility Checker", icon: Calculator },
  { id: "courses", label: "Course Explorer", icon: BookOpen },
  { id: "documents", label: "Document Checklist", icon: CheckSquare },
  { id: "faqs", label: "Admission FAQs", icon: HelpCircle },
];

export function AdmissionAssistantPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const {
    students,
    selectedStudentId,
    selectedStudent,
    setSelectedStudentId,
    loading: studentsLoading,
    error: studentsError,
    retryLoad: retryStudents,
  } = useStudents();
  const { getAssessmentsForStudent } = useAssessments();
  const { getAnalysesForStudent } = useResumeAnalyses();
  const {
    loading: admissionLoading,
    error: admissionError,
    getConversationsForStudent,
    getEligibilityChecksForStudent,
    getChecklistItemsForStudent,
    retryLoad: retryAdmission,
  } = useAdmissionAssistant();

  const [activeTab, setActiveTab] = useState<AdmissionWorkspaceTab>("overview");
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [prefilledQuestion, setPrefilledQuestion] = useState<string | null>(null);
  const [preselectedCourseId, setPreselectedCourseId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((res) => {
        if (active) setAiConfigured(res.aiConfigured);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Reset active conversation and cross-tab prefill state when switching students
  useEffect(() => {
    setActiveConversationId(null);
    setPrefilledQuestion(null);
    setPreselectedCourseId(null);
  }, [selectedStudentId]);

  const studentOptions: CustomSelectOption[] = useMemo(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.fullName,
        description: [s.academicLevel, s.majorOrTrack, s.targetGoal]
          .filter(Boolean)
          .join(" · "),
        badge: s.academicLevel,
      })),
    [students]
  );

  const studentAssessments = getAssessmentsForStudent(selectedStudent?.id ?? null);
  const latestAssessment = studentAssessments[0] ?? null;
  const latestPerformance = useMemo(
    () => (latestAssessment ? evaluateAcademicPerformance(latestAssessment) : null),
    [latestAssessment]
  );

  const studentResumes = getAnalysesForStudent(selectedStudent?.id ?? null);
  const latestResume = studentResumes[0] ?? null;

  const conversations = getConversationsForStudent(selectedStudent?.id ?? null);
  const eligibilityChecks = getEligibilityChecksForStudent(selectedStudent?.id ?? null);
  const checklistItems = getChecklistItemsForStudent(selectedStudent?.id ?? null);
  const checklistStats = useMemo(
    () => computeChecklistStats(checklistItems),
    [checklistItems]
  );

  const studentContextSummary = useMemo(() => {
    if (!selectedStudent) return "";
    const parts = [
      `Student Name: ${selectedStudent.fullName}`,
      `Current Academic Level: ${selectedStudent.academicLevel}`,
    ];
    if (selectedStudent.majorOrTrack) {
      parts.push(`Major / Track: ${selectedStudent.majorOrTrack}`);
    }
    if (selectedStudent.targetGoal) {
      parts.push(`Target Goal: ${selectedStudent.targetGoal}`);
    }
    if (selectedStudent.careerInterests?.length) {
      parts.push(`Career Interests: ${selectedStudent.careerInterests.join(", ")}`);
    }
    if (latestPerformance && latestAssessment) {
      parts.push(
        `Latest Academic Assessment (${latestAssessment.assessmentDate}): API ${latestPerformance.academicPerformanceIndicator}/100, Risk Level ${latestPerformance.riskLevel}, Attendance ${latestPerformance.attendancePercentage}%`
      );
    }
    if (latestResume?.education?.length) {
      const edu = latestResume.education[0];
      parts.push(
        `Resume Education Summary: ${[edu.degree, edu.field, edu.institution]
          .filter(Boolean)
          .join(" - ")}`
      );
    }
    if (latestResume?.flatSkills?.length) {
      parts.push(
        `Extracted Skills: ${latestResume.flatSkills.slice(0, 12).join(", ")}`
      );
    }
    return parts.join("\n");
  }, [selectedStudent, latestPerformance, latestAssessment, latestResume]);

  const handleOpenQuestionInChat = (question: string) => {
    setPrefilledQuestion(question);
    setActiveTab("chat");
  };

  const handleOpenCourseEligibility = (courseId: string) => {
    setPreselectedCourseId(courseId);
    setActiveTab("eligibility");
  };

  const handleResumeConversation = (conversationId: string) => {
    setActiveConversationId(conversationId);
    setActiveTab("chat");
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <SectionHeader
        kicker="Academic Applications"
        title="AI Admission Assistant"
        description="Guide students through eligibility verification, sample course pathways, document readiness, and grounded admission Q&A."
        action={
          students.length > 0 ? (
            <div className="w-full sm:w-72">
              <CustomSelect
                id="admission-student-select"
                ariaLabel="Select active student profile"
                leadingIcon={Users}
                value={selectedStudentId ?? ""}
                onChange={(val) => setSelectedStudentId(val || null)}
                options={studentOptions}
                searchable
                searchPlaceholder="Filter students..."
                placeholder="Select a student..."
              />
            </div>
          ) : undefined
        }
      />

      {(studentsError || admissionError) && (
        <ErrorState
          title="Firestore synchronization issue"
          message={studentsError || admissionError || "Could not load student admission records."}
          onRetry={() => {
            retryStudents();
            retryAdmission();
          }}
        />
      )}

      {studentsLoading ? (
        <LoadingState rows={4} label="Loading student profiles..." />
      ) : !selectedStudent ? (
        <EmptyState
          icon={GraduationCap}
          title="Select or add a student to launch Admission Assistant"
          description="Create a student profile in Student Management so eligibility checks, document checklists, and AI admission conversations are saved securely per student."
          actionLabel="Open Student Roster"
          onAction={() => navigate("/students")}
        />
      ) : (
        <>
          {/* Workspace Tab Bar */}
          <nav
            aria-label="Admission Assistant sections"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#15151C] border border-white/[0.08] rounded-xl"
          >
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-[#7C3AED] text-white"
                      : "text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-white/[0.04]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* TAB 1: DASHBOARD OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Welcome + Guidance Overview Banner */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[#D4AF37]">
                      Counsellor Admission Desk
                    </span>
                    <span className="text-xs text-[#71717A]">
                      ·{" "}
                      {aiConfigured
                        ? "Gemini AI + Verified FAQ Grounding Ready"
                        : "Verified FAQ Mode (Gemini Key Unconfigured)"}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold text-[#F4F4F6]">
                    {userProfile?.displayName
                      ? `Advising ${selectedStudent.fullName} — Ready to plan next steps`
                      : `Advising ${selectedStudent.fullName}`}
                  </h2>
                  <p className="text-sm text-[#A1A1AA] leading-relaxed">
                    Combine academic profile context with deterministic eligibility math, sample course exploration, document tracking, and verified Q&amp;A. Official institutional cutoffs, dates, and fees are never fabricated.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab("eligibility")}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-sm font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Calculator className="w-4 h-4 text-[#D4AF37]" />
                    <span>Check Eligibility</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("chat")}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bot className="w-4 h-4" />
                    <span>Ask AI Counsellor</span>
                  </button>
                </div>
              </section>

              {/* Unified Metric Strip */}
              <section
                aria-label="Admission readiness metrics"
                className="bg-[#15151C] border border-white/[0.08] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]"
              >
                <div className="px-5 py-5">
                  <p className="text-xs text-[#A1A1AA]">Document Readiness</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-[#D4AF37] mt-1.5">
                    {admissionLoading ? "—" : `${checklistStats.completionPercentage}%`}
                  </p>
                  <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
                    {checklistStats.preparedCount}/{checklistStats.totalCount} prepared
                  </p>
                </div>

                <div className="px-5 py-5">
                  <p className="text-xs text-[#A1A1AA]">Eligibility Checks</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
                    {admissionLoading ? "—" : eligibilityChecks.length}
                  </p>
                  <p className="text-[11px] text-[#71717A] mt-0.5">
                    Saved evaluations
                  </p>
                </div>

                <div className="px-5 py-5">
                  <p className="text-xs text-[#A1A1AA]">Counsellor Chats</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
                    {admissionLoading ? "—" : conversations.length}
                  </p>
                  <p className="text-[11px] text-[#71717A] mt-0.5">
                    Saved conversations
                  </p>
                </div>

                <div className="px-5 py-5">
                  <p className="text-xs text-[#A1A1AA]">Sample Pathways &amp; FAQs</p>
                  <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
                    {SAMPLE_ADMISSION_COURSES.length} / {ADMISSION_FAQ_ITEMS.length}
                  </p>
                  <p className="text-[11px] text-[#71717A] mt-0.5">
                    Courses / verified FAQs
                  </p>
                </div>
              </section>

              {/* Editorial Split: Student Academic Profile Summary & Module Quick Access */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Student Academic Profile Summary + Recent Conversations */}
                <div className="lg:col-span-7 space-y-6">
                  <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                      <div>
                        <h3 className="text-base font-semibold text-[#F4F4F6]">
                          Student Academic Profile Summary
                        </h3>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">
                          Live context shared with the Eligibility Checker &amp; AI Counsellor
                        </p>
                      </div>
                      <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-[#0E0E12] border border-white/[0.1] text-[#D4AF37]">
                        {selectedStudent.academicLevel}
                      </span>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1">
                        <dt className="text-[#71717A]">Major / Academic Track</dt>
                        <dd className="text-sm font-medium text-[#F4F4F6]">
                          {selectedStudent.majorOrTrack || "Not specified"}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-[#71717A]">Target Career / Study Goal</dt>
                        <dd className="text-sm font-medium text-[#F4F4F6]">
                          {selectedStudent.targetGoal || "Not specified"}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-[#71717A]">Latest Academic Indicator</dt>
                        <dd className="text-sm font-medium text-[#F4F4F6] font-mono-tabular">
                          {latestPerformance
                            ? `${latestPerformance.academicPerformanceIndicator}/100 (${latestPerformance.riskLevel})`
                            : "No assessment recorded"}
                        </dd>
                      </div>
                      <div className="space-y-1">
                        <dt className="text-[#71717A]">Resume Education &amp; Skills</dt>
                        <dd className="text-sm font-medium text-[#F4F4F6]">
                          {latestResume
                            ? `${latestResume.education[0]?.degree || "Analyzed"} · ${latestResume.flatSkills.length} skills`
                            : "No resume analyzed"}
                        </dd>
                      </div>
                    </dl>

                    {selectedStudent.careerInterests &&
                      selectedStudent.careerInterests.length > 0 && (
                        <div className="pt-2 border-t border-white/[0.06] text-xs text-[#A1A1AA]">
                          <span className="text-[#71717A]">Interests: </span>
                          <span className="text-[#E4E4E7]">
                            {selectedStudent.careerInterests.join(" · ")}
                          </span>
                        </div>
                      )}
                  </section>

                  <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                      <div>
                        <h3 className="text-base font-semibold text-[#F4F4F6]">
                          Recent Admission Conversations
                        </h3>
                        <p className="text-xs text-[#A1A1AA] mt-0.5">
                          Resume saved Q&amp;A threads for {selectedStudent.fullName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("chat")}
                        className="text-xs text-[#A78BFA] hover:underline cursor-pointer"
                      >
                        Open AI Chat
                      </button>
                    </div>

                    {conversations.length === 0 ? (
                      <div className="py-6 text-center space-y-2">
                        <p className="text-xs text-[#71717A]">
                          No saved conversations yet for {selectedStudent.fullName}.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenQuestionInChat(
                              "Explain the admission process step by step."
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:underline cursor-pointer"
                        >
                          <span>Start with: &ldquo;Explain the admission process step by step.&rdquo;</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-white/[0.06]">
                        {conversations.slice(0, 4).map((conv) => (
                          <li key={conv.id}>
                            <button
                              type="button"
                              onClick={() => handleResumeConversation(conv.id)}
                              className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[#F4F4F6] truncate">
                                  {conv.title}
                                </p>
                                <p className="text-xs text-[#71717A] truncate mt-0.5">
                                  {conv.messageCount} turns · {conv.lastMessagePreview}
                                </p>
                              </div>
                              <ArrowRight className="w-4 h-4 text-[#52525B] shrink-0" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {/* Quick Module Links & Guidance Highlights */}
                <section className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-2">
                  <div className="border-b border-white/[0.06] pb-3 mb-1">
                    <h3 className="text-base font-semibold text-[#F4F4F6]">
                      Admission Guidance Tools
                    </h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Jump directly to any admission preparation workflow
                    </p>
                  </div>

                  <ul className="divide-y divide-white/[0.06]">
                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("eligibility")}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
                      >
                        <div className="flex items-start gap-3">
                          <Calculator className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0" />
                          <div>
                            <p className="text-sm font-medium text-[#F4F4F6]">
                              Admission Eligibility Checker
                            </p>
                            <p className="text-xs text-[#71717A] mt-0.5">
                              Compute aggregate % and review configured vs unverified rules ({eligibilityChecks.length} saved)
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-[#D4AF37] shrink-0" />
                      </button>
                    </li>

                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("courses")}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
                      >
                        <div className="flex items-start gap-3">
                          <Compass className="w-4 h-4 text-[#A78BFA] mt-0.5 shrink-0" />
                          <div>
                            <p className="text-sm font-medium text-[#F4F4F6]">
                              Sample Course Explorer
                            </p>
                            <p className="text-xs text-[#71717A] mt-0.5">
                              Browse {SAMPLE_ADMISSION_COURSES.length} sample UG, PG &amp; diploma pathways
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-[#D4AF37] shrink-0" />
                      </button>
                    </li>

                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("documents")}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
                      >
                        <div className="flex items-start gap-3">
                          <CheckSquare className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-sm font-medium text-[#F4F4F6]">
                              Document Preparation Checklist
                            </p>
                            <p className="text-xs text-[#71717A] mt-0.5">
                              {checklistStats.preparedCount} of {checklistStats.totalCount} documents prepared ({checklistStats.completionPercentage}%)
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-[#D4AF37] shrink-0" />
                      </button>
                    </li>

                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("faqs")}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
                      >
                        <div className="flex items-start gap-3">
                          <HelpCircle className="w-4 h-4 text-[#A78BFA] mt-0.5 shrink-0" />
                          <div>
                            <p className="text-sm font-medium text-[#F4F4F6]">
                              Verified Admission FAQ Base
                            </p>
                            <p className="text-xs text-[#71717A] mt-0.5">
                              Search verified guidance across all 7 admission categories
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-[#D4AF37] shrink-0" />
                      </button>
                    </li>
                  </ul>
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: AI ADMISSION CHAT */}
          {activeTab === "chat" && (
            <AdmissionChatPanel
              student={selectedStudent}
              studentContextSummary={studentContextSummary}
              aiConfigured={aiConfigured}
              activeConversationId={activeConversationId}
              onSelectConversationId={setActiveConversationId}
              prefilledQuestion={prefilledQuestion}
              onConsumePrefilledQuestion={() => setPrefilledQuestion(null)}
            />
          )}

          {/* TAB 3: ELIGIBILITY CHECKER */}
          {activeTab === "eligibility" && (
            <EligibilityCheckerPanel
              student={selectedStudent}
              preselectedCourseId={preselectedCourseId}
              onConsumePreselectedCourse={() => setPreselectedCourseId(null)}
            />
          )}

          {/* TAB 4: COURSE EXPLORER */}
          {activeTab === "courses" && (
            <CourseExplorerPanel
              onSelectCourseForEligibility={handleOpenCourseEligibility}
            />
          )}

          {/* TAB 5: DOCUMENT CHECKLIST */}
          {activeTab === "documents" && (
            <DocumentChecklistPanel student={selectedStudent} />
          )}

          {/* TAB 6: ADMISSION FAQS */}
          {activeTab === "faqs" && (
            <AdmissionFaqPanel onAskInChat={handleOpenQuestionInChat} />
          )}
        </>
      )}
    </motion.div>
  );
}

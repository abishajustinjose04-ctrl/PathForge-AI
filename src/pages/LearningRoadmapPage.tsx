import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  LineChart as LineChartIcon,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { MilestoneAccordionRow } from "../components/roadmap/MilestoneAccordionRow";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useCareerRecommendations } from "../contexts/CareerRecommendationsContext";
import { useLearningRoadmaps } from "../contexts/LearningRoadmapsContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import { CAREER_PROFILES } from "../data/careerProfiles";
import { VERIFIED_LEARNING_RESOURCES } from "../data/learningResources";
import { generateLearningRoadmap } from "../lib/api";
import { evaluateCareerCompatibility } from "../lib/careerMatcher";
import { evaluateAcademicPerformance } from "../lib/performanceCalculator";
import {
  buildDeterministicRoadmap,
  computeRoadmapProgress,
  computeSkillGapsForCareer,
  DEFAULT_LEARNING_PREFERENCES,
} from "../lib/roadmapGenerator";
import type {
  LearningFormatPreference,
  LearningLevel,
  LearningPreferences,
  RoadmapMilestoneStatus,
  StudentLearningRoadmap,
} from "../types/domain";

type MilestoneFilter = "all" | "remaining" | "in_progress" | "completed";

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

export function LearningRoadmapPage() {
  const {
    students,
    selectedStudentId,
    selectedStudent,
    setSelectedStudentId,
    updateLearningPreferences,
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
    loading: careerLoading,
    error: careerError,
    retryLoad: retryCareer,
  } = useCareerRecommendations();

  const {
    getRoadmapsForStudent,
    loading: roadmapsLoading,
    error: roadmapsError,
    saveRoadmap,
    updateRoadmapProgress,
    deleteRoadmap,
    retryLoad: retryRoadmaps,
  } = useLearningRoadmaps();

  const { notifySuccess, notifyInfo, notifyWarning, notifyError } = useNotifications();

  // Career & learning preferences form state
  const [selectedCareerId, setSelectedCareerId] = useState<string>(CAREER_PROFILES[0].id);
  const [prefsDraft, setPrefsDraft] = useState<LearningPreferences>(
    DEFAULT_LEARNING_PREFERENCES
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Active roadmap selection & interactive UI state
  const [activeRoadmapId, setActiveRoadmapId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [updatingProgress, setUpdatingProgress] = useState(false);
  const [expandedMilestoneIds, setExpandedMilestoneIds] = useState<Record<string, boolean>>(
    {}
  );
  const [milestoneFilter, setMilestoneFilter] = useState<MilestoneFilter>("all");
  const [weeklyHoursEdit, setWeeklyHoursEdit] = useState<number>(10);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCatalogueDrawer, setShowCatalogueDrawer] = useState(false);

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

  const savedCareerSnapshots = useMemo(
    () => getRecommendationsForStudent(selectedStudentId),
    [getRecommendationsForStudent, selectedStudentId]
  );
  const latestCareerSnapshot = savedCareerSnapshots[0] ?? null;

  const savedRoadmaps = useMemo(
    () => getRoadmapsForStudent(selectedStudentId),
    [getRoadmapsForStudent, selectedStudentId]
  );

  // Live deterministic compatibility score used for default recommendation + gap scoring
  const liveCareerEval = useMemo(() => {
    if (!selectedStudent) return null;
    return evaluateCareerCompatibility({
      student: selectedStudent,
      latestResume,
      latestAssessment,
    });
  }, [selectedStudent, latestResume, latestAssessment]);

  const topRecommendedCareerId = useMemo(() => {
    if (
      latestCareerSnapshot?.topCareerId &&
      CAREER_PROFILES.some((c) => c.id === latestCareerSnapshot.topCareerId)
    ) {
      return latestCareerSnapshot.topCareerId;
    }
    if (liveCareerEval && !liveCareerEval.insufficientData) {
      return liveCareerEval.recommendations[0]?.careerId ?? CAREER_PROFILES[0].id;
    }
    return CAREER_PROFILES[0].id;
  }, [latestCareerSnapshot, liveCareerEval]);

  // Sync student preferences, career default, and active roadmap when student switches
  useEffect(() => {
    if (!selectedStudent) {
      setPrefsDraft(DEFAULT_LEARNING_PREFERENCES);
      setSelectedCareerId(CAREER_PROFILES[0].id);
      setActiveRoadmapId(null);
      return;
    }

    const savedPrefs = selectedStudent.learningPreferences;
    const nextPrefs: LearningPreferences = savedPrefs
      ? {
          learningLevel: savedPrefs.learningLevel,
          weeklyHours: savedPrefs.weeklyHours,
          targetWeeks: savedPrefs.targetWeeks,
          learningPreference: savedPrefs.learningPreference,
          preferredCareerId: savedPrefs.preferredCareerId,
        }
      : { ...DEFAULT_LEARNING_PREFERENCES, preferredCareerId: topRecommendedCareerId };

    setPrefsDraft(nextPrefs);

    const preferredId = savedPrefs?.preferredCareerId;
    if (preferredId && CAREER_PROFILES.some((c) => c.id === preferredId)) {
      setSelectedCareerId(preferredId);
    } else {
      setSelectedCareerId(topRecommendedCareerId);
    }

    setConfirmResetOpen(false);
    setConfirmDeleteId(null);
    setExpandedMilestoneIds({});
  }, [selectedStudent?.id, selectedStudent?.learningPreferences, topRecommendedCareerId]);

  // Keep activeRoadmapId bound to a roadmap belonging to the currently selected student
  useEffect(() => {
    if (!selectedStudentId || savedRoadmaps.length === 0) {
      setActiveRoadmapId(null);
      return;
    }
    setActiveRoadmapId((prev) => {
      if (prev && savedRoadmaps.some((r) => r.id === prev)) return prev;
      return savedRoadmaps[0].id;
    });
  }, [selectedStudentId, savedRoadmaps]);

  const activeRoadmap: StudentLearningRoadmap | null = useMemo(() => {
    if (!activeRoadmapId) return null;
    return savedRoadmaps.find((r) => r.id === activeRoadmapId) ?? null;
  }, [activeRoadmapId, savedRoadmaps]);

  useEffect(() => {
    if (activeRoadmap) {
      setWeeklyHoursEdit(activeRoadmap.preferences.weeklyHours);
    }
  }, [activeRoadmap?.id, activeRoadmap?.preferences.weeklyHours]);

  const selectedCareer = useMemo(
    () => CAREER_PROFILES.find((c) => c.id === selectedCareerId) ?? CAREER_PROFILES[0],
    [selectedCareerId]
  );

  const selectedCareerCompatScore = useMemo(() => {
    const snapRec = latestCareerSnapshot?.recommendations.find(
      (r) => r.careerId === selectedCareer.id
    );
    if (snapRec) return snapRec.compatibilityScore;
    if (liveCareerEval && !liveCareerEval.insufficientData) {
      return (
        liveCareerEval.recommendations.find((r) => r.careerId === selectedCareer.id)
          ?.compatibilityScore ?? null
      );
    }
    return null;
  }, [latestCareerSnapshot, liveCareerEval, selectedCareer.id]);

  const liveSkillGaps = useMemo(() => {
    if (!selectedStudent) return null;
    return computeSkillGapsForCareer({
      student: selectedStudent,
      career: selectedCareer,
      latestResume,
      latestAssessment,
      compatibilityScore: selectedCareerCompatScore,
    });
  }, [
    selectedStudent,
    selectedCareer,
    latestResume,
    latestAssessment,
    selectedCareerCompatScore,
  ]);

  const activeProgress = useMemo(() => {
    if (!activeRoadmap) return null;
    return computeRoadmapProgress(
      activeRoadmap.milestones,
      activeRoadmap.preferences.weeklyHours
    );
  }, [activeRoadmap]);

  // Find the next milestone to resume for the "Continue Learning" action
  const nextActionableMilestone = useMemo(() => {
    if (!activeRoadmap) return null;
    return (
      activeRoadmap.milestones.find((m) => m.status === "in_progress") ??
      activeRoadmap.milestones.find((m) => m.status === "not_started") ??
      null
    );
  }, [activeRoadmap]);

  // Recharts stage progress analytics derived strictly from real milestone statuses
  const stageChartData = useMemo(() => {
    if (!activeRoadmap) return [];
    return activeRoadmap.stages.map((stage) => {
      const stageMilestones = activeRoadmap.milestones.filter(
        (m) => m.stageId === stage.id
      );
      const total = stageMilestones.length;
      const completed = stageMilestones.filter((m) => m.status === "completed").length;
      const inProgress = stageMilestones.filter((m) => m.status === "in_progress").length;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      return {
        stageId: stage.id,
        label: `S${stage.stageNumber}: ${stage.title.split(" ")[0]}`,
        fullTitle: `Stage ${stage.stageNumber}: ${stage.title}`,
        completionPct: pct,
        completed,
        inProgress,
        total,
        fill: pct === 100 ? "#10B981" : inProgress > 0 ? "#D4AF37" : "#7C3AED",
      };
    });
  }, [activeRoadmap]);

  const handleSavePreferences = async () => {
    if (!selectedStudent) return;
    if (selectedStudent.status === "archived") {
      notifyWarning(
        "Restore this archived student in Student Management before updating learning preferences.",
        "Archived Student"
      );
      return;
    }

    setSavingPrefs(true);
    try {
      await updateLearningPreferences(selectedStudent.id, {
        ...prefsDraft,
        preferredCareerId: selectedCareerId,
      });
      notifySuccess(
        `Saved learning preferences (${prefsDraft.learningLevel}, ${prefsDraft.weeklyHours} hrs/wk) for ${selectedStudent.fullName}.`,
        "Preferences Saved"
      );
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Failed to save learning preferences.",
        "Save Failed"
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleGenerateRoadmap = async (preferDeterministic: boolean) => {
    if (!selectedStudent || !liveSkillGaps) return;
    if (selectedStudent.status === "archived") {
      notifyWarning(
        "Restore this archived student before generating a new roadmap.",
        "Archived Student"
      );
      return;
    }

    const effectivePrefs: LearningPreferences = {
      learningLevel: prefsDraft.learningLevel,
      weeklyHours: Math.min(80, Math.max(1, Math.round(Number(prefsDraft.weeklyHours) || 10))),
      targetWeeks: Math.min(52, Math.max(2, Math.round(Number(prefsDraft.targetWeeks) || 12))),
      learningPreference: prefsDraft.learningPreference,
      preferredCareerId: selectedCareerId,
    };

    setGenerating(true);
    try {
      const latestEval = latestAssessment
        ? evaluateAcademicPerformance(latestAssessment)
        : null;

      let generatedResult: {
        roadmap: ReturnType<typeof buildDeterministicRoadmap>;
        generationMode: "gemini" | "deterministic";
        modelUsed: string;
        fallbackReason?: string;
      };

      try {
        generatedResult = await generateLearningRoadmap({
          student: {
            id: selectedStudent.id,
            fullName: selectedStudent.fullName,
            academicLevel: selectedStudent.academicLevel,
            majorOrTrack: selectedStudent.majorOrTrack,
            targetGoal: selectedStudent.targetGoal,
            careerInterests: selectedStudent.careerInterests,
          },
          careerId: selectedCareer.id,
          preferences: effectivePrefs,
          skillGapSummary: liveSkillGaps,
          latestAssessmentSummary:
            latestAssessment && latestEval
              ? {
                  assessmentDate: latestAssessment.assessmentDate,
                  studyHoursPerWeek: latestAssessment.studyHoursPerWeek,
                  academicPerformanceIndicator: latestEval.academicPerformanceIndicator,
                  riskLevel: latestEval.riskLevel,
                }
              : null,
          preferDeterministic,
        });
      } catch (serverErr) {
        const draft = buildDeterministicRoadmap({
          student: selectedStudent,
          career: selectedCareer,
          skillGapSummary: liveSkillGaps,
          preferences: effectivePrefs,
          latestAssessment,
        });
        generatedResult = {
          roadmap: draft,
          generationMode: "deterministic",
          modelUsed: "client-deterministic-fallback",
          fallbackReason:
            serverErr instanceof Error
              ? `Server unavailable (${serverErr.message}); generated deterministic roadmap locally.`
              : "Generated deterministic skill-gap roadmap locally.",
        };
      }

      const progressSummary = computeRoadmapProgress(
        generatedResult.roadmap.milestones,
        effectivePrefs.weeklyHours
      );

      const newRoadmapId = await saveRoadmap(selectedStudent.id, {
        careerId: selectedCareer.id,
        careerTitle: selectedCareer.title,
        title: generatedResult.roadmap.title,
        generationMode: generatedResult.generationMode,
        modelUsed: generatedResult.modelUsed,
        preferences: effectivePrefs,
        skillGapSummary: liveSkillGaps,
        stages: generatedResult.roadmap.stages,
        milestones: generatedResult.roadmap.milestones,
        resourceIds: generatedResult.roadmap.resourceIds,
        portfolioCapstone: generatedResult.roadmap.portfolioCapstone,
        totalEstimatedWeeks: generatedResult.roadmap.totalEstimatedWeeks,
        totalEstimatedHours: generatedResult.roadmap.totalEstimatedHours,
        progressSummary,
      });

      setActiveRoadmapId(newRoadmapId);
      setMilestoneFilter("all");
      if (generatedResult.roadmap.milestones[0]) {
        setExpandedMilestoneIds({ [generatedResult.roadmap.milestones[0].id]: true });
      }

      if (generatedResult.fallbackReason) {
        notifyWarning(generatedResult.fallbackReason, "Fallback Roadmap Saved");
      } else {
        notifySuccess(
          `Saved ${
            generatedResult.generationMode === "gemini" ? "Gemini-personalized" : "deterministic"
          } ${selectedCareer.title} roadmap for ${selectedStudent.fullName}.`,
          "Roadmap Generated"
        );
      }
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not generate or save roadmap.",
        "Generation Failed"
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleMilestoneStatusChange = async (
    milestoneId: string,
    nextStatus: RoadmapMilestoneStatus
  ) => {
    if (!activeRoadmap || !selectedStudent) return;
    const prevMilestone = activeRoadmap.milestones.find((m) => m.id === milestoneId);
    if (!prevMilestone || prevMilestone.status === nextStatus) return;

    const updatedMilestones = activeRoadmap.milestones.map((m) => {
      if (m.id !== milestoneId) return m;
      return {
        ...m,
        status: nextStatus,
        completedAtMs: nextStatus === "completed" ? Date.now() : null,
      };
    });

    const nextProgress = computeRoadmapProgress(
      updatedMilestones,
      activeRoadmap.preferences.weeklyHours
    );

    setUpdatingProgress(true);
    try {
      await updateRoadmapProgress(selectedStudent.id, activeRoadmap.id, {
        milestones: updatedMilestones,
        preferences: activeRoadmap.preferences,
        progressSummary: nextProgress,
        totalEstimatedWeeks: activeRoadmap.totalEstimatedWeeks,
        totalEstimatedHours: activeRoadmap.totalEstimatedHours,
      });

      if (nextStatus === "completed") {
        notifySuccess(
          `Completed "${prevMilestone.title}" (${nextProgress.completionPercentage}% overall).`,
          "Milestone Completed"
        );
      } else if (prevMilestone.status === "completed") {
        notifyInfo(`Reopened "${prevMilestone.title}" for further practice.`, "Milestone Reopened");
      } else {
        notifyInfo(`Started "${prevMilestone.title}".`, "Milestone In Progress");
      }
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Failed to update milestone progress.",
        "Update Failed"
      );
    } finally {
      setUpdatingProgress(false);
    }
  };

  const handleSaveMilestoneNotes = async (milestoneId: string, notes: string) => {
    if (!activeRoadmap || !selectedStudent) return;
    const updatedMilestones = activeRoadmap.milestones.map((m) =>
      m.id === milestoneId ? { ...m, notes } : m
    );
    const nextProgress = computeRoadmapProgress(
      updatedMilestones,
      activeRoadmap.preferences.weeklyHours
    );

    try {
      await updateRoadmapProgress(selectedStudent.id, activeRoadmap.id, {
        milestones: updatedMilestones,
        preferences: activeRoadmap.preferences,
        progressSummary: nextProgress,
        totalEstimatedWeeks: activeRoadmap.totalEstimatedWeeks,
        totalEstimatedHours: activeRoadmap.totalEstimatedHours,
      });
      notifySuccess("Saved milestone study notes to Firestore.", "Notes Saved");
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not save milestone notes.",
        "Save Failed"
      );
    }
  };

  const handleUpdateWeeklyHours = async () => {
    if (!activeRoadmap || !selectedStudent) return;
    const safeHours = Math.min(80, Math.max(1, Math.round(Number(weeklyHoursEdit) || 10)));
    const nextPrefs: LearningPreferences = {
      ...activeRoadmap.preferences,
      weeklyHours: safeHours,
    };
    const nextProgress = computeRoadmapProgress(activeRoadmap.milestones, safeHours);
    const nextTotalWeeks = Math.max(
      1,
      Math.ceil(activeRoadmap.totalEstimatedHours / safeHours)
    );

    setUpdatingProgress(true);
    try {
      await updateRoadmapProgress(selectedStudent.id, activeRoadmap.id, {
        milestones: activeRoadmap.milestones,
        preferences: nextPrefs,
        progressSummary: nextProgress,
        totalEstimatedWeeks: nextTotalWeeks,
        totalEstimatedHours: activeRoadmap.totalEstimatedHours,
      });
      notifyInfo(
        `Updated study pace to ${safeHours} hrs/week (~${nextProgress.remainingWeeks} weeks remaining).`,
        "Schedule Updated"
      );
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Failed to update weekly study hours.",
        "Update Failed"
      );
    } finally {
      setUpdatingProgress(false);
    }
  };

  const handleConfirmResetProgress = async () => {
    if (!activeRoadmap || !selectedStudent) return;
    const resetMilestones = activeRoadmap.milestones.map((m) => ({
      ...m,
      status: "not_started" as const,
      completedAtMs: null,
    }));
    const resetProgress = computeRoadmapProgress(
      resetMilestones,
      activeRoadmap.preferences.weeklyHours
    );

    setUpdatingProgress(true);
    try {
      await updateRoadmapProgress(selectedStudent.id, activeRoadmap.id, {
        milestones: resetMilestones,
        preferences: activeRoadmap.preferences,
        progressSummary: resetProgress,
        totalEstimatedWeeks: activeRoadmap.totalEstimatedWeeks,
        totalEstimatedHours: activeRoadmap.totalEstimatedHours,
      });
      setConfirmResetOpen(false);
      notifyInfo("Reset milestone completion progress to 0%.", "Progress Reset");
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not reset roadmap progress.",
        "Reset Failed"
      );
    } finally {
      setUpdatingProgress(false);
    }
  };

  const handleDeleteRoadmap = async (roadmap: StudentLearningRoadmap) => {
    try {
      await deleteRoadmap(roadmap.studentId, roadmap.id);
      if (activeRoadmapId === roadmap.id) {
        setActiveRoadmapId(null);
      }
      setConfirmDeleteId(null);
      notifySuccess(`Deleted "${roadmap.title}".`, "Roadmap Deleted");
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : "Could not delete saved roadmap.",
        "Delete Failed"
      );
    }
  };

  const handleContinueLearning = () => {
    if (!nextActionableMilestone) return;
    setMilestoneFilter("all");
    setExpandedMilestoneIds((prev) => ({
      ...prev,
      [nextActionableMilestone.id]: true,
    }));
    const el = document.getElementById(`milestone-${nextActionableMilestone.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    notifyInfo(`Jumped to "${nextActionableMilestone.title}".`, "Continue Learning");
  };

  const loading =
    studentsLoading || resumesLoading || assessmentsLoading || careerLoading || roadmapsLoading;
  const loadError =
    studentsError || resumesError || assessmentsError || careerError || roadmapsError;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      <SectionHeader
        kicker="Curriculum & Milestones"
        title="Personalized Learning Roadmap"
        description="Convert verified resume skills and career gaps into a structured, trackable 5-stage learning plan backed by official learning resources."
        action={
          <button
            type="button"
            onClick={() => setShowCatalogueDrawer((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>
              {showCatalogueDrawer
                ? "Hide Resource Catalogue"
                : `Verified Catalogue (${VERIFIED_LEARNING_RESOURCES.length})`}
            </span>
          </button>
        }
      />

      {showCatalogueDrawer && (
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Verified Learning Resource Catalogue ({VERIFIED_LEARNING_RESOURCES.length})
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Authoritative official documentation and courses. Roadmap generation selects
                strictly from this verified list.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                  <th className="py-2.5 px-3">Resource</th>
                  <th className="py-2.5 px-3">Skill</th>
                  <th className="py-2.5 px-3">Provider</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Level</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {VERIFIED_LEARNING_RESOURCES.map((res) => (
                  <tr key={res.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3">
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#A78BFA] hover:underline"
                      >
                        <span>{res.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      <p className="text-[11px] text-[#71717A] mt-0.5">{res.rationale}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#F4F4F6] whitespace-nowrap">
                      {res.primarySkill}
                    </td>
                    <td className="py-2.5 px-3 text-[#A1A1AA] whitespace-nowrap">
                      {res.provider}
                    </td>
                    <td className="py-2.5 px-3 text-[#A1A1AA] whitespace-nowrap">
                      {res.resourceType}
                    </td>
                    <td className="py-2.5 px-3 text-[#D4AF37] whitespace-nowrap">
                      {res.difficultyLevel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {loading ? (
        <LoadingState
          rows={4}
          label="Syncing student profiles, resumes, career paths, and saved roadmaps..."
        />
      ) : loadError ? (
        <ErrorState
          title="Could not load learning roadmap workspace"
          message={loadError}
          onRetry={() => {
            retryStudents();
            retryResumes();
            retryAssessments();
            retryCareer();
            retryRoadmaps();
          }}
        />
      ) : students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student profiles available"
          description="Create a student profile in Student Management first so PathForge AI can tailor and track their learning roadmap."
          actionLabel="Go to Student Management"
          onAction={() => {
            window.location.assign("/students");
          }}
        />
      ) : (
        <div className="space-y-8">
          {/* Active Student Bar + Continue Learning CTA */}
          <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#A1A1AA]">Active Student</p>
              <p className="text-base font-semibold text-[#F4F4F6] truncate">
                {selectedStudent?.fullName}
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
              <label className="flex items-center gap-2">
                <span className="text-xs text-[#A1A1AA] whitespace-nowrap">Switch Student:</span>
                <select
                  value={selectedStudentId ?? ""}
                  onChange={(e) => {
                    const nextId = e.target.value || null;
                    setSelectedStudentId(nextId);
                    const nextStudent = students.find((s) => s.id === nextId);
                    if (nextStudent) {
                      notifyInfo(
                        `Loaded learning roadmaps for ${nextStudent.fullName}.`,
                        "Student Switched",
                        "roadmap-student-switch"
                      );
                    }
                  }}
                  className="bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3 py-1.5 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED] max-w-[230px]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </label>

              {activeRoadmap && nextActionableMilestone && (
                <button
                  type="button"
                  onClick={handleContinueLearning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-xs font-medium text-[#E5C158] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Continue Learning</span>
                </button>
              )}
            </div>
          </div>

          {/* Missing Resume / Career Recommendation Guidance */}
          {(!latestResume || !latestAssessment) && (
            <div className="bg-[#15151C] border border-[#D4AF37]/30 rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-[#F4F4F6]">
                    {!latestResume
                      ? "No analyzed resume uploaded yet for this student"
                      : "No academic assessment logged yet for this student"}
                  </p>
                  <p className="text-[#A1A1AA] leading-relaxed">
                    {!latestResume
                      ? "Because no verified resume skills exist yet, PathForge AI treats all target career skills as unverified gaps rather than assuming prior mastery. Upload a resume to personalize skill exemptions."
                      : "Upload a performance assessment in Performance Analysis to calibrate roadmap workload against verified study hours."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 text-xs">
                {!latestResume && (
                  <Link
                    to="/resume"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] font-medium text-[#F4F4F6] whitespace-nowrap"
                  >
                    <FileSearch className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Upload Resume</span>
                  </Link>
                )}
                {!latestAssessment && (
                  <Link
                    to="/performance"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] font-medium text-[#F4F4F6] whitespace-nowrap"
                  >
                    <LineChartIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Record Assessment</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Career Selection, Skill Gaps Summary & Learning Preferences */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Career Selector + Verified Existing Skills vs Missing Gaps */}
            <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F4F4F6]">
                    Target Career &amp; Skill Gaps
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Defaulted from Career Recommendations
                  </p>
                </div>
                <Link
                  to="/career"
                  className="text-xs text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
                >
                  View Matches
                </Link>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="roadmap-career-select"
                  className="block text-xs font-medium text-[#A1A1AA]"
                >
                  Target Career Path
                </label>
                <select
                  id="roadmap-career-select"
                  value={selectedCareerId}
                  onChange={(e) => {
                    const nextCareerId = e.target.value;
                    setSelectedCareerId(nextCareerId);
                    const nextCareer = CAREER_PROFILES.find((c) => c.id === nextCareerId);
                    if (nextCareer) {
                      notifyInfo(
                        `Switched skill-gap preview to ${nextCareer.title}.`,
                        "Career Selected",
                        "roadmap-career-switch"
                      );
                    }
                  }}
                  className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                >
                  {CAREER_PROFILES.map((career) => (
                    <option key={career.id} value={career.id}>
                      {career.title}
                      {career.id === topRecommendedCareerId ? " (Top Recommended)" : ""}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[#71717A] leading-relaxed">
                  {selectedCareer.shortDescription}
                  {selectedCareerCompatScore !== null
                    ? ` Compatibility Score: ${selectedCareerCompatScore}%.`
                    : ""}
                </p>
              </div>

              {liveSkillGaps && (
                <div className="space-y-3 pt-2 border-t border-white/[0.06] text-xs">
                  <div>
                    <p className="text-[#A1A1AA] font-medium">
                      Verified Existing Skills ({liveSkillGaps.existingTechnicalSkills.length})
                    </p>
                    <p className="text-emerald-300 mt-1 leading-relaxed">
                      {liveSkillGaps.existingTechnicalSkills.length > 0
                        ? liveSkillGaps.existingTechnicalSkills.join(" · ")
                        : "None verified yet from resume"}
                    </p>
                  </div>

                  <div>
                    <p className="text-[#A1A1AA] font-medium">
                      Missing Required Skills ({liveSkillGaps.missingRequiredSkills.length})
                    </p>
                    <p className="text-[#E5C158] mt-1 leading-relaxed">
                      {liveSkillGaps.missingRequiredSkills.length > 0
                        ? liveSkillGaps.missingRequiredSkills.join(" · ")
                        : "All required core skills already evidenced — roadmap focuses on applied depth and portfolio."}
                    </p>
                  </div>

                  <div>
                    <p className="text-[#A1A1AA] font-medium">
                      Important Optional Gaps ({liveSkillGaps.missingOptionalSkills.length})
                    </p>
                    <p className="text-[#A78BFA] mt-1 leading-relaxed">
                      {liveSkillGaps.missingOptionalSkills.length > 0
                        ? liveSkillGaps.missingOptionalSkills.join(" · ")
                        : "All optional role skills already covered"}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Learning Preferences & Roadmap Generator Controls */}
            <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                <div>
                  <h2 className="text-base font-semibold text-[#F4F4F6]">
                    Learning Schedule &amp; Preferences
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Personalize depth, weekly study hours, target duration, and resource style
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={() => void handleSavePreferences()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{savingPrefs ? "Saving..." : "Save Preferences"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pref-level"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Learning Level
                  </label>
                  <select
                    id="pref-level"
                    value={prefsDraft.learningLevel}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        learningLevel: e.target.value as LearningLevel,
                      }))
                    }
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pref-format"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Learning Format Preference
                  </label>
                  <select
                    id="pref-format"
                    value={prefsDraft.learningPreference}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        learningPreference: e.target.value as LearningFormatPreference,
                      }))
                    }
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  >
                    <option value="mixed">Mixed (Docs + Projects)</option>
                    <option value="documentation">Official Documentation</option>
                    <option value="video">Guided Courses / Interactive</option>
                    <option value="hands_on">Hands-On Projects First</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pref-hours"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Weekly Available Study Hours
                  </label>
                  <input
                    id="pref-hours"
                    type="number"
                    min={1}
                    max={80}
                    value={prefsDraft.weeklyHours}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        weeklyHours: Math.min(80, Math.max(1, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm font-mono-tabular text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pref-weeks"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Preferred Duration (Weeks)
                  </label>
                  <input
                    id="pref-weeks"
                    type="number"
                    min={2}
                    max={52}
                    value={prefsDraft.targetWeeks}
                    onChange={(e) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        targetWeeks: Math.min(52, Math.max(2, Number(e.target.value) || 2)),
                      }))
                    }
                    className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm font-mono-tabular text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#71717A] font-mono-tabular">
                  Estimated Study Budget: {prefsDraft.weeklyHours * prefsDraft.targetWeeks} hrs
                  over {prefsDraft.targetWeeks} weeks
                </span>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerateRoadmap(true)}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    Generate Deterministic Plan
                  </button>

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerateRoadmap(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {generating ? "Generating Roadmap..." : "Generate Personalized Roadmap"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Active Roadmap Workspace OR Empty State */}
          {!activeRoadmap || !activeProgress ? (
            <EmptyState
              icon={Compass}
              title={`No saved learning roadmap for ${selectedStudent?.fullName ?? "this student"} yet`}
              description="Select a target career goal and study schedule above, then click Generate Personalized Roadmap to build and save a trackable 5-stage plan."
              secondaryNote="PathForge AI links milestones exclusively to verified official documentation and courses, falling back cleanly to deterministic planning if Gemini is unavailable."
            />
          ) : (
            <div className="space-y-8">
              {/* Active Roadmap Header & Progress KPI Strip */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
                <div className="px-6 py-5 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                      <span className="text-[#D4AF37] font-medium">
                        {activeRoadmap.careerTitle}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeRoadmap.generationMode === "gemini"
                          ? `Gemini (${activeRoadmap.modelUsed})`
                          : "Deterministic Engine"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeRoadmap.preferences.learningLevel}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-[#F4F4F6] truncate">
                      {activeRoadmap.title}
                    </h2>
                    <p className="text-xs text-[#71717A]">
                      {activeRoadmap.skillGapSummary.dataSourcesSummary}
                    </p>
                  </div>

                  {/* Study Hours Adjuster & Explicit Reset Confirmation */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="active-weekly-hours" className="text-xs text-[#A1A1AA]">
                        Hrs/wk:
                      </label>
                      <input
                        id="active-weekly-hours"
                        type="number"
                        min={1}
                        max={80}
                        value={weeklyHoursEdit}
                        onChange={(e) =>
                          setWeeklyHoursEdit(
                            Math.min(80, Math.max(1, Number(e.target.value) || 1))
                          )
                        }
                        className="w-16 bg-[#0E0E12] border border-white/[0.1] rounded-lg px-2 py-1 text-xs font-mono-tabular text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED]"
                      />
                      <button
                        type="button"
                        disabled={
                          updatingProgress ||
                          weeklyHoursEdit === activeRoadmap.preferences.weeklyHours
                        }
                        onClick={() => void handleUpdateWeeklyHours()}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-40 text-xs font-medium text-[#F4F4F6] cursor-pointer whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>

                    {confirmResetOpen ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={updatingProgress}
                          onClick={() => void handleConfirmResetProgress()}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium cursor-pointer"
                        >
                          Confirm Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetOpen(false)}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.06] text-[#A1A1AA] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          updatingProgress ||
                          (activeProgress.completedMilestones === 0 &&
                            activeProgress.inProgressMilestones === 0)
                        }
                        onClick={() => setConfirmResetOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] disabled:opacity-40 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Progress</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Progress Metrics Strip */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">Total Milestones</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {activeProgress.totalMilestones}
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">Completed</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-emerald-300 mt-1">
                      {activeProgress.completedMilestones}
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">In Progress</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#E5C158] mt-1">
                      {activeProgress.inProgressMilestones}
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">Remaining</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1">
                      {activeProgress.remainingMilestones}
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">Overall Progress</p>
                    <p className="font-mono-tabular text-2xl font-semibold text-[#A78BFA] mt-1">
                      {activeProgress.completionPercentage}%
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-[#A1A1AA]">Remaining Est.</p>
                    <p className="font-mono-tabular text-lg font-semibold text-[#D4AF37] mt-1.5">
                      {activeProgress.remainingHours}h · {activeProgress.remainingWeeks}w
                    </p>
                  </div>
                </div>
              </section>

              {/* Progress Bar Chart + Completed Skills Tracker */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="border-b border-white/[0.06] pb-3">
                    <h3 className="text-base font-semibold text-[#F4F4F6]">
                      Progress by Learning Stage
                    </h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      Completion percentage derived directly from saved milestone statuses
                    </p>
                  </div>

                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stageChartData}
                        margin={{ top: 8, right: 16, left: -12, bottom: 8 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="rgba(255,255,255,0.06)"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          stroke="#71717A"
                          tick={{ fill: "#E4E4E7", fontSize: 11 }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          stroke="#71717A"
                          tick={{ fill: "#A1A1AA", fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "rgba(124, 58, 237, 0.08)" }}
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
                                fullTitle?: string;
                                completed?: number;
                                inProgress?: number;
                                total?: number;
                              };
                            }
                          ) => [
                            `${value}% (${props?.payload?.completed ?? 0}/${
                              props?.payload?.total ?? 0
                            } completed, ${props?.payload?.inProgress ?? 0} in progress)`,
                            props?.payload?.fullTitle ?? "Stage",
                          ]}
                        />
                        <Bar dataKey="completionPct" radius={[6, 6, 0, 0]} maxBarSize={44}>
                          {stageChartData.map((entry) => (
                            <Cell key={entry.stageId} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="border-b border-white/[0.06] pb-3 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-[#F4F4F6]">
                        Completed Skills &amp; Next Focus
                      </h3>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">
                        Skills unlocked as milestones are marked complete
                      </p>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>

                  <div className="space-y-4 text-xs">
                    <div>
                      <p className="text-[#A1A1AA] font-medium">
                        Completed Roadmap Skills ({activeProgress.completedSkills.length})
                      </p>
                      <p className="text-emerald-300 mt-1 leading-relaxed">
                        {activeProgress.completedSkills.length > 0
                          ? activeProgress.completedSkills.join(" · ")
                          : "Mark any milestone as Completed below to record skill mastery."}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/[0.06]">
                      <p className="text-[#A1A1AA] font-medium">Up Next</p>
                      {nextActionableMilestone ? (
                        <div className="mt-1 space-y-2">
                          <p className="text-[#F4F4F6] font-medium">
                            {nextActionableMilestone.title}
                          </p>
                          <button
                            type="button"
                            onClick={handleContinueLearning}
                            className="inline-flex items-center gap-1.5 text-[#A78BFA] hover:underline cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Open next milestone</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-emerald-300 mt-1">
                          All milestones in this roadmap are marked complete.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Visual Stage-Based Roadmap & Expandable Interactive Milestones */}
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[#F4F4F6]">
                      Stage-Based Learning Milestones
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Expand any milestone for exercises, mini projects, verified resource links,
                      and personal study notes
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#15151C] border border-white/[0.08] rounded-lg self-start sm:self-auto">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "remaining", label: "Remaining" },
                        { id: "in_progress", label: "In Progress" },
                        { id: "completed", label: "Completed" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMilestoneFilter(tab.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          milestoneFilter === tab.id
                            ? "bg-[#7C3AED] text-white"
                            : "text-[#A1A1AA] hover:text-[#F4F4F6]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-5">
                  {activeRoadmap.stages.map((stage) => {
                    const stageMilestonesAll = activeRoadmap.milestones.filter(
                      (m) => m.stageId === stage.id
                    );
                    const filteredMilestones = stageMilestonesAll.filter((m) => {
                      if (milestoneFilter === "all") return true;
                      if (milestoneFilter === "remaining") return m.status !== "completed";
                      return m.status === milestoneFilter;
                    });

                    const stageCompleted = stageMilestonesAll.filter(
                      (m) => m.status === "completed"
                    ).length;

                    if (filteredMilestones.length === 0 && milestoneFilter !== "all") {
                      return null;
                    }

                    return (
                      <article
                        key={stage.id}
                        className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-white/[0.06] pb-3.5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4AF37]">
                              <span className="font-mono-tabular">
                                Stage 0{stage.stageNumber}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{stage.estimatedWeeks}w est.</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#A1A1AA]">
                                {stage.skillsCovered.join(", ")}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-[#F4F4F6]">
                              {stage.title}
                            </h3>
                            <p className="text-xs text-[#A1A1AA] leading-relaxed">
                              {stage.focusSummary}
                            </p>
                          </div>

                          <span className="font-mono-tabular text-xs text-[#E4E4E7] whitespace-nowrap shrink-0">
                            {stageCompleted}/{stageMilestonesAll.length} done
                          </span>
                        </div>

                        <div className="divide-y divide-white/[0.06]">
                          {filteredMilestones.map((ms) => (
                            <MilestoneAccordionRow
                              key={ms.id}
                              milestone={ms}
                              expanded={Boolean(expandedMilestoneIds[ms.id])}
                              busy={updatingProgress}
                              onToggleExpand={() =>
                                setExpandedMilestoneIds((prev) => ({
                                  ...prev,
                                  [ms.id]: !prev[ms.id],
                                }))
                              }
                              onChangeStatus={(status) =>
                                void handleMilestoneStatusChange(ms.id, status)
                              }
                              onSaveNotes={(notes) => handleSaveMilestoneNotes(ms.id, notes)}
                            />
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              {/* Final Portfolio Capstone Specification */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#D4AF37]" />
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Final Portfolio Project: {activeRoadmap.portfolioCapstone.title}
                    </h2>
                  </div>
                  <span className="text-xs text-[#A78BFA]">
                    {activeRoadmap.portfolioCapstone.skillsApplied.join(" · ")}
                  </span>
                </div>

                <p className="text-sm text-[#E4E4E7] leading-relaxed">
                  {activeRoadmap.portfolioCapstone.description}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-[#F4F4F6]">Required Deliverables</p>
                    <ul className="space-y-1.5 text-[#A1A1AA] list-disc list-inside">
                      {activeRoadmap.portfolioCapstone.deliverables.map((d, i) => (
                        <li key={`del-${i}`} className="leading-relaxed">
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-[#F4F4F6]">Evaluation Criteria</p>
                    <ul className="space-y-1.5 text-[#A1A1AA] list-disc list-inside">
                      {activeRoadmap.portfolioCapstone.evaluationCriteria.map((c, i) => (
                        <li key={`eval-${i}`} className="leading-relaxed">
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* Saved Roadmap History Table */}
          <section className="bg-[#15151C] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  Saved Learning Roadmaps ({selectedStudent?.fullName})
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Persisted in Cloud Firestore with live milestone progress across sessions
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-[#A1A1AA]">
                {savedRoadmaps.length} roadmap{savedRoadmaps.length === 1 ? "" : "s"}
              </span>
            </div>

            {savedRoadmaps.length === 0 ? (
              <div className="p-6 text-xs text-[#71717A] text-center">
                No roadmaps saved yet for {selectedStudent?.fullName}. Generate a roadmap above
                to begin tracking milestones.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-xs font-medium text-[#A1A1AA]">
                      <th className="py-3 px-5">Roadmap</th>
                      <th className="py-3 px-4">Career</th>
                      <th className="py-3 px-4">Progress</th>
                      <th className="py-3 px-4">Updated</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
                    {savedRoadmaps.map((item) => {
                      const isActive = item.id === activeRoadmapId;
                      return (
                        <tr
                          key={item.id}
                          className={isActive ? "bg-[#7C3AED]/[0.08]" : "hover:bg-white/[0.02]"}
                        >
                          <td className="py-3.5 px-5">
                            <p className="font-medium text-[#F4F4F6]">{item.title}</p>
                            <p className="text-xs text-[#71717A]">
                              {item.generationMode === "gemini" ? "Gemini" : "Deterministic"} ·{" "}
                              {item.preferences.learningLevel} · {item.preferences.weeklyHours}{" "}
                              hrs/wk
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#E4E4E7] whitespace-nowrap">
                            {item.careerTitle}
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-xs text-emerald-300 whitespace-nowrap">
                            {item.progressSummary.completionPercentage}% (
                            {item.progressSummary.completedMilestones}/
                            {item.progressSummary.totalMilestones})
                          </td>
                          <td className="py-3.5 px-4 font-mono-tabular text-xs text-[#A1A1AA] whitespace-nowrap">
                            {formatTimestamp(
                              item.updatedAt?.toMillis?.() ?? item.createdAt?.toMillis?.()
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveRoadmapId(item.id);
                                  setMilestoneFilter("all");
                                  notifyInfo(`Loaded "${item.title}".`, "Roadmap Loaded");
                                }}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                                  isActive
                                    ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                    : "bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F4F4F6]"
                                }`}
                              >
                                {isActive ? "Active" : "Load"}
                              </button>

                              {confirmDeleteId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteRoadmap(item)}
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
                                  aria-label="Delete saved roadmap"
                                  title="Delete roadmap"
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
    </motion.div>
  );
}

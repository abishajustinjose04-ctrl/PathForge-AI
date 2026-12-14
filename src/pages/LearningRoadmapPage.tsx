import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  LineChart as LineChartIcon,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { MilestoneAccordionRow } from "../components/roadmap/MilestoneAccordionRow";
import { CustomSelect, type CustomSelectOption } from "../components/ui/CustomSelect";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useAuth } from "../contexts/AuthContext";
import { useCareerRecommendations } from "../contexts/CareerRecommendationsContext";
import { useLearningRoadmaps } from "../contexts/LearningRoadmapsContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useResumeAnalyses } from "../contexts/ResumeAnalysesContext";
import { useStudents } from "../contexts/StudentsContext";
import { CAREER_PROFILES } from "../data/careerProfiles";
import { VERIFIED_LEARNING_RESOURCES } from "../data/learningResources";
import { generateLearningRoadmap } from "../lib/api";
import { evaluateCareerCompatibility } from "../lib/careerMatcher";
import {
  verifyParentStudentOwnership,
  type CreateLearningRoadmapInput,
  type ParentOwnershipDiagnostic,
} from "../lib/firestoreService";
import { evaluateAcademicPerformance } from "../lib/performanceCalculator";
import {
  buildDeterministicRoadmap,
  computeMilestonePrerequisiteInfo,
  computeRoadmapProgress,
  computeSkillGapsForCareer,
  DEFAULT_LEARNING_PREFERENCES,
  getNextActionableMilestone,
} from "../lib/roadmapGenerator";
import type {
  LearningFormatPreference,
  LearningLevel,
  LearningPreferences,
  RoadmapMilestoneStatus,
  StudentLearningRoadmap,
} from "../types/domain";

type MilestoneFilter = "all" | "remaining" | "in_progress" | "completed";
type RoadmapWorkflowStatus =
  | "idle"
  | "generating"
  | "generated_saving"
  | "saved"
  | "save_failed";

interface UnsavedRoadmapDraft {
  studentId: string;
  input: CreateLearningRoadmapInput;
  fallbackReason?: string;
}

interface ParsedSaveError {
  message: string;
  operationType?: string;
  path?: string | null;
  authUid?: string;
}

const FEATURED_CAREER_ORDER = [
  "machine-learning-engineer",
  "full-stack-developer",
  "ai-application-developer",
  "data-analyst",
  "frontend-developer",
] as const;

const LEARNING_LEVEL_OPTIONS: CustomSelectOption[] = [
  {
    value: "Beginner",
    label: "Beginner",
    description: "Foundational concepts, guided drills, and core syntax mastery",
  },
  {
    value: "Intermediate",
    label: "Intermediate",
    description: "Applied feature builds, testing workflows, and architecture",
  },
  {
    value: "Advanced",
    label: "Advanced",
    description: "Production hardening, system trade-offs, and capstone depth",
  },
];

const LEARNING_FORMAT_OPTIONS: CustomSelectOption[] = [
  {
    value: "mixed",
    label: "Mixed (Docs + Projects)",
    description: "Balanced official documentation and hands-on coding tasks",
  },
  {
    value: "documentation",
    label: "Official Documentation",
    description: "Primary reference guides, API specs, and technical reading",
  },
  {
    value: "video",
    label: "Guided Courses / Interactive",
    description: "Structured walkthroughs and interactive learning modules",
  },
  {
    value: "hands_on",
    label: "Hands-On Projects First",
    description: "Incremental coding exercises and prototype-driven practice",
  },
];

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

function parseFirestoreSaveError(err: unknown): ParsedSaveError {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
      authInfo?: { userId?: string };
    };
    if (parsed && typeof parsed.error === "string") {
      return {
        message: parsed.error,
        operationType: parsed.operationType,
        path: parsed.path,
        authUid: parsed.authInfo?.userId,
      };
    }
  } catch {
    // Non-JSON error message
  }
  return { message: raw || "Failed to save roadmap locally." };
}

export function LearningRoadmapPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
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
  const [savingRoadmap, setSavingRoadmap] = useState(false);
  const [workflowStatus, setWorkflowStatus] = useState<RoadmapWorkflowStatus>("idle");
  const [saveErrorDetail, setSaveErrorDetail] = useState<ParsedSaveError | null>(null);
  const [ownershipDiag, setOwnershipDiag] = useState<ParentOwnershipDiagnostic | null>(null);
  const [unsavedDraft, setUnsavedDraft] = useState<UnsavedRoadmapDraft | null>(null);
  const [previewUnsaved, setPreviewUnsaved] = useState(false);
  const [updatingProgress, setUpdatingProgress] = useState(false);
  const [expandedMilestoneIds, setExpandedMilestoneIds] = useState<Record<string, boolean>>(
    {}
  );
  const [milestoneFilter, setMilestoneFilter] = useState<MilestoneFilter>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [weeklyHoursEdit, setWeeklyHoursEdit] = useState<number>(10);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCatalogueDrawer, setShowCatalogueDrawer] = useState(false);

  // Concurrency and student-switching safety refs
  const activeStudentIdRef = useRef<string | null>(selectedStudentId);
  const generationTokenRef = useRef<number>(0);
  const saveInFlightRef = useRef<boolean>(false);
  const latestActiveRoadmapRef = useRef<StudentLearningRoadmap | null>(null);
  const updateQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    activeStudentIdRef.current = selectedStudentId;
  }, [selectedStudentId]);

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

    generationTokenRef.current += 1;
    setConfirmResetOpen(false);
    setConfirmDeleteId(null);
    setExpandedMilestoneIds({});
    setMilestoneFilter("all");
    setStageFilter("all");
    setPreviewUnsaved(false);
    setSaveErrorDetail(null);
    setOwnershipDiag(null);
    setWorkflowStatus("idle");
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
    latestActiveRoadmapRef.current = activeRoadmap;
  }, [activeRoadmap]);

  const unsavedDraftForStudent = useMemo(() => {
    if (!unsavedDraft || !selectedStudentId || unsavedDraft.studentId !== selectedStudentId) {
      return null;
    }
    return unsavedDraft;
  }, [unsavedDraft, selectedStudentId]);

  const isUnsavedPreview = Boolean(
    unsavedDraftForStudent && (previewUnsaved || !activeRoadmap)
  );

  const displayedRoadmap: Omit<StudentLearningRoadmap, "id" | "createdAt" | "updatedAt"> | null =
    useMemo(() => {
      if (isUnsavedPreview && unsavedDraftForStudent) {
        return {
          ownerId: user?.uid ?? "",
          studentId: unsavedDraftForStudent.studentId,
          ...unsavedDraftForStudent.input,
        };
      }
      return activeRoadmap;
    }, [isUnsavedPreview, unsavedDraftForStudent, activeRoadmap, user?.uid]);

  useEffect(() => {
    if (displayedRoadmap) {
      setWeeklyHoursEdit(displayedRoadmap.preferences.weeklyHours);
    }
  }, [activeRoadmap?.id, isUnsavedPreview, displayedRoadmap?.preferences.weeklyHours]);

  const selectedCareer = useMemo(
    () => CAREER_PROFILES.find((c) => c.id === selectedCareerId) ?? CAREER_PROFILES[0],
    [selectedCareerId]
  );

  const studentSelectOptions: CustomSelectOption[] = useMemo(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.fullName,
        description: `${s.academicLevel}${s.majorOrTrack ? ` · ${s.majorOrTrack}` : ""}`,
        badge: s.status === "archived" ? "Archived" : undefined,
        keywords: [s.academicLevel, s.majorOrTrack ?? "", s.targetGoal ?? ""],
      })),
    [students]
  );

  const careerSelectOptions: CustomSelectOption[] = useMemo(() => {
    const featuredRank = new Map<string, number>(
      FEATURED_CAREER_ORDER.map((id, idx) => [id, idx])
    );
    const ordered = [...CAREER_PROFILES].sort((a, b) => {
      const rankA = featuredRank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const rankB = featuredRank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return rankA - rankB;
    });
    return ordered.map((career) => ({
      value: career.id,
      label: career.title,
      description: career.shortDescription,
      badge: career.id === topRecommendedCareerId ? "Top Recommended" : undefined,
      keywords: [
        ...career.requiredTechnicalSkills,
        ...career.importantOptionalSkills,
        ...career.relatedInterests,
      ],
    }));
  }, [topRecommendedCareerId]);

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
    if (!displayedRoadmap) return null;
    return computeRoadmapProgress(
      displayedRoadmap.milestones,
      displayedRoadmap.preferences.weeklyHours
    );
  }, [displayedRoadmap]);

  const prerequisiteInfo = useMemo(() => {
    if (!displayedRoadmap) return {};
    return computeMilestonePrerequisiteInfo(
      displayedRoadmap.stages,
      displayedRoadmap.milestones
    );
  }, [displayedRoadmap]);

  // Find the next unlocked milestone to resume for the "Continue Learning" action
  const nextActionableMilestone = useMemo(() => {
    if (!displayedRoadmap) return null;
    return getNextActionableMilestone(
      displayedRoadmap.stages,
      displayedRoadmap.milestones
    );
  }, [displayedRoadmap]);

  const stageFilterOptions: CustomSelectOption[] = useMemo(() => {
    if (!displayedRoadmap) {
      return [{ value: "all", label: "All Stages" }];
    }
    return [
      {
        value: "all",
        label: `All Stages (${displayedRoadmap.stages.length})`,
        description: "Show milestones across every learning stage",
      },
      ...displayedRoadmap.stages.map((stage) => ({
        value: stage.id,
        label: `Stage 0${stage.stageNumber}: ${stage.title}`,
        description: `${stage.estimatedWeeks}w est. · ${stage.skillsCovered.slice(0, 3).join(", ")}`,
      })),
    ];
  }, [displayedRoadmap]);

  // Recharts stage progress analytics derived strictly from real milestone statuses
  const stageChartData = useMemo(() => {
    if (!displayedRoadmap) return [];
    return displayedRoadmap.stages.map((stage) => {
      const stageMilestones = displayedRoadmap.milestones.filter(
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
  }, [displayedRoadmap]);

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

  const persistGeneratedDraft = async (
    draft: UnsavedRoadmapDraft,
    studentDisplayName: string
  ) => {
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    setSavingRoadmap(true);
    setWorkflowStatus("generated_saving");
    setSaveErrorDetail(null);
    setOwnershipDiag(null);

    try {
      const newRoadmapId = await saveRoadmap(draft.studentId, draft.input);
      setUnsavedDraft((prev) =>
        prev?.studentId === draft.studentId ? null : prev
      );

      if (activeStudentIdRef.current === draft.studentId) {
        setPreviewUnsaved(false);
        setActiveRoadmapId(newRoadmapId);
        setWorkflowStatus("saved");
        setSaveErrorDetail(null);
        setOwnershipDiag(null);
        setMilestoneFilter("all");
        setStageFilter("all");
        if (draft.input.milestones[0]) {
          setExpandedMilestoneIds({ [draft.input.milestones[0].id]: true });
        }
      }

      if (draft.fallbackReason) {
        notifyWarning(draft.fallbackReason, "Roadmap Saved (Fallback)");
      } else {
        notifySuccess(
          `Saved ${
            draft.input.generationMode === "gemini" ? "Gemini-personalized" : "deterministic"
          } ${draft.input.careerTitle} roadmap for ${studentDisplayName}.`,
          "Roadmap Saved"
        );
      }
    } catch (saveErr) {
      const parsed = parseFirestoreSaveError(saveErr);
      const diag = await verifyParentStudentOwnership(
        draft.studentId,
        user?.uid ?? "",
        draft.input
      );
      if (activeStudentIdRef.current === draft.studentId) {
        setWorkflowStatus("save_failed");
        setSaveErrorDetail(parsed);
        setPreviewUnsaved(true);
        setOwnershipDiag(diag);
      }
      notifyError(
        `Roadmap generated, but saving failed: ${parsed.message}`,
        "Save Failed"
      );
    } finally {
      saveInFlightRef.current = false;
      setSavingRoadmap(false);
    }
  };

  const handleGenerateRoadmap = async (preferDeterministic: boolean) => {
    if (!selectedStudent || !liveSkillGaps || generating || saveInFlightRef.current) return;
    if (selectedStudent.status === "archived") {
      notifyWarning(
        "Restore this archived student before generating a new roadmap.",
        "Archived Student"
      );
      return;
    }

    const targetStudent = selectedStudent;
    const targetCareer = selectedCareer;
    const targetSkillGaps = liveSkillGaps;
    const myGenToken = ++generationTokenRef.current;

    const effectivePrefs: LearningPreferences = {
      learningLevel: prefsDraft.learningLevel,
      weeklyHours: Math.min(80, Math.max(1, Math.round(Number(prefsDraft.weeklyHours) || 10))),
      targetWeeks: Math.min(52, Math.max(2, Math.round(Number(prefsDraft.targetWeeks) || 12))),
      learningPreference: prefsDraft.learningPreference,
      preferredCareerId: selectedCareerId,
    };

    setGenerating(true);
    setWorkflowStatus("generating");
    setSaveErrorDetail(null);
    setOwnershipDiag(null);

    let generatedResult: {
      roadmap: ReturnType<typeof buildDeterministicRoadmap>;
      generationMode: "gemini" | "deterministic";
      modelUsed: string;
      fallbackReason?: string;
    };

    try {
      const latestEval = latestAssessment
        ? evaluateAcademicPerformance(latestAssessment)
        : null;

      try {
        generatedResult = await generateLearningRoadmap({
          student: {
            id: targetStudent.id,
            fullName: targetStudent.fullName,
            academicLevel: targetStudent.academicLevel,
            majorOrTrack: targetStudent.majorOrTrack,
            targetGoal: targetStudent.targetGoal,
            careerInterests: targetStudent.careerInterests,
          },
          careerId: targetCareer.id,
          preferences: effectivePrefs,
          skillGapSummary: targetSkillGaps,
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
          student: targetStudent,
          career: targetCareer,
          skillGapSummary: targetSkillGaps,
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
    } catch (genErr) {
      if (generationTokenRef.current === myGenToken) {
        setWorkflowStatus("idle");
        setGenerating(false);
      }
      notifyError(
        genErr instanceof Error ? genErr.message : "Could not generate roadmap.",
        "Generation Failed"
      );
      return;
    }

    if (
      generationTokenRef.current !== myGenToken ||
      activeStudentIdRef.current !== targetStudent.id
    ) {
      setGenerating(false);
      return;
    }

    const progressSummary = computeRoadmapProgress(
      generatedResult.roadmap.milestones,
      effectivePrefs.weeklyHours
    );

    const draft: UnsavedRoadmapDraft = {
      studentId: targetStudent.id,
      fallbackReason: generatedResult.fallbackReason,
      input: {
        careerId: targetCareer.id,
        careerTitle: targetCareer.title,
        title: generatedResult.roadmap.title,
        generationMode: generatedResult.generationMode,
        modelUsed: generatedResult.modelUsed,
        preferences: effectivePrefs,
        skillGapSummary: targetSkillGaps,
        stages: generatedResult.roadmap.stages,
        milestones: generatedResult.roadmap.milestones,
        resourceIds: generatedResult.roadmap.resourceIds,
        portfolioCapstone: generatedResult.roadmap.portfolioCapstone,
        totalEstimatedWeeks: generatedResult.roadmap.totalEstimatedWeeks,
        totalEstimatedHours: generatedResult.roadmap.totalEstimatedHours,
        progressSummary,
      },
    };

    // Preserve generated roadmap in React state before attempting Firestore save
    setUnsavedDraft(draft);
    setPreviewUnsaved(true);
    setMilestoneFilter("all");
    setStageFilter("all");
    if (draft.input.milestones[0]) {
      setExpandedMilestoneIds({ [draft.input.milestones[0].id]: true });
    }
    setGenerating(false);

    await persistGeneratedDraft(draft, targetStudent.fullName);
  };

  const handleRetrySaveDraft = async () => {
    if (!unsavedDraftForStudent || saveInFlightRef.current) return;
    const targetStudent = students.find((s) => s.id === unsavedDraftForStudent.studentId);
    await persistGeneratedDraft(unsavedDraftForStudent, targetStudent?.fullName ?? "Student");
  };

  const runSerializedRoadmapUpdate = (task: () => Promise<void>): Promise<void> => {
    const next = updateQueueRef.current.then(task, task);
    updateQueueRef.current = next.catch(() => undefined);
    return next;
  };

  const handleJumpToMilestone = (targetMilestoneId: string, toastTitle?: string) => {
    setMilestoneFilter("all");
    setStageFilter("all");
    setExpandedMilestoneIds((prev) => ({
      ...prev,
      [targetMilestoneId]: true,
    }));
    window.setTimeout(() => {
      const el = document.getElementById(`milestone-${targetMilestoneId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
    if (toastTitle) {
      const target = displayedRoadmap?.milestones.find((m) => m.id === targetMilestoneId);
      if (target) {
        notifyInfo(`Opened "${target.title}".`, toastTitle);
      }
    }
  };

  const handleMilestoneStatusChange = async (
    milestoneId: string,
    nextStatus: RoadmapMilestoneStatus
  ) => {
    await runSerializedRoadmapUpdate(async () => {
      const currentRoadmap = latestActiveRoadmapRef.current;
      const studentId = activeStudentIdRef.current;
      if (!currentRoadmap || !studentId || currentRoadmap.studentId !== studentId) return;

      const prevMilestone = currentRoadmap.milestones.find((m) => m.id === milestoneId);
      if (!prevMilestone || prevMilestone.status === nextStatus) return;

      if (nextStatus === "in_progress" || nextStatus === "completed") {
        const prereqs = computeMilestonePrerequisiteInfo(
          currentRoadmap.stages,
          currentRoadmap.milestones
        );
        const prereq = prereqs[milestoneId];
        if (prereq && !prereq.unlocked) {
          notifyWarning(
            `Complete prerequisite "${prereq.blockingPrerequisiteLabel ?? "prior milestone"}" first.`,
            "Prerequisite Required"
          );
          if (prereq.blockingMilestoneId) {
            handleJumpToMilestone(prereq.blockingMilestoneId);
          }
          return;
        }
      }

      const updatedMilestones = currentRoadmap.milestones.map((m) => {
        if (m.id !== milestoneId) return m;
        return {
          ...m,
          status: nextStatus,
          completedAtMs: nextStatus === "completed" ? Date.now() : null,
        };
      });

      const nextProgress = computeRoadmapProgress(
        updatedMilestones,
        currentRoadmap.preferences.weeklyHours
      );

      latestActiveRoadmapRef.current = {
        ...currentRoadmap,
        milestones: updatedMilestones,
        progressSummary: nextProgress,
      };

      setUpdatingProgress(true);
      try {
        await updateRoadmapProgress(studentId, currentRoadmap.id, {
          milestones: updatedMilestones,
          preferences: currentRoadmap.preferences,
          progressSummary: nextProgress,
          totalEstimatedWeeks: currentRoadmap.totalEstimatedWeeks,
          totalEstimatedHours: currentRoadmap.totalEstimatedHours,
        });

        if (nextStatus === "completed") {
          notifySuccess(
            `Completed "${prevMilestone.title}" (${nextProgress.completionPercentage}% overall).`,
            "Milestone Completed"
          );
        } else if (prevMilestone.status === "completed") {
          notifyInfo(
            `Reopened "${prevMilestone.title}" for further practice.`,
            "Milestone Reopened"
          );
        } else if (nextStatus === "not_started") {
          notifyInfo(`Paused "${prevMilestone.title}".`, "Milestone Paused");
        } else {
          notifyInfo(`Started "${prevMilestone.title}".`, "Milestone In Progress");
        }
      } catch (err) {
        latestActiveRoadmapRef.current = currentRoadmap;
        notifyError(
          err instanceof Error ? err.message : "Failed to update milestone progress.",
          "Update Failed"
        );
      } finally {
        setUpdatingProgress(false);
      }
    });
  };

  const handleSaveMilestoneNotes = async (milestoneId: string, notes: string) => {
    await runSerializedRoadmapUpdate(async () => {
      const currentRoadmap = latestActiveRoadmapRef.current;
      const studentId = activeStudentIdRef.current;
      if (!currentRoadmap || !studentId || currentRoadmap.studentId !== studentId) return;

      const updatedMilestones = currentRoadmap.milestones.map((m) =>
        m.id === milestoneId ? { ...m, notes } : m
      );
      const nextProgress = computeRoadmapProgress(
        updatedMilestones,
        currentRoadmap.preferences.weeklyHours
      );

      latestActiveRoadmapRef.current = {
        ...currentRoadmap,
        milestones: updatedMilestones,
        progressSummary: nextProgress,
      };

      try {
        await updateRoadmapProgress(studentId, currentRoadmap.id, {
          milestones: updatedMilestones,
          preferences: currentRoadmap.preferences,
          progressSummary: nextProgress,
          totalEstimatedWeeks: currentRoadmap.totalEstimatedWeeks,
          totalEstimatedHours: currentRoadmap.totalEstimatedHours,
        });
        notifySuccess("Saved milestone study notes locally.", "Notes Saved");
      } catch (err) {
        latestActiveRoadmapRef.current = currentRoadmap;
        notifyError(
          err instanceof Error ? err.message : "Could not save milestone notes.",
          "Save Failed"
        );
        throw err;
      }
    });
  };

  const handleUpdateWeeklyHours = async () => {
    await runSerializedRoadmapUpdate(async () => {
      const currentRoadmap = latestActiveRoadmapRef.current;
      const studentId = activeStudentIdRef.current;
      if (!currentRoadmap || !studentId || currentRoadmap.studentId !== studentId) return;

      const safeHours = Math.min(80, Math.max(1, Math.round(Number(weeklyHoursEdit) || 10)));
      const nextPrefs: LearningPreferences = {
        ...currentRoadmap.preferences,
        weeklyHours: safeHours,
      };
      const nextProgress = computeRoadmapProgress(currentRoadmap.milestones, safeHours);
      const nextTotalWeeks = Math.min(
        104,
        Math.max(1, Math.ceil(currentRoadmap.totalEstimatedHours / safeHours))
      );

      latestActiveRoadmapRef.current = {
        ...currentRoadmap,
        preferences: nextPrefs,
        progressSummary: nextProgress,
        totalEstimatedWeeks: nextTotalWeeks,
      };

      setUpdatingProgress(true);
      try {
        await updateRoadmapProgress(studentId, currentRoadmap.id, {
          milestones: currentRoadmap.milestones,
          preferences: nextPrefs,
          progressSummary: nextProgress,
          totalEstimatedWeeks: nextTotalWeeks,
          totalEstimatedHours: currentRoadmap.totalEstimatedHours,
        });
        notifyInfo(
          `Updated study pace to ${safeHours} hrs/week (~${nextProgress.remainingWeeks} weeks remaining).`,
          "Schedule Updated"
        );
      } catch (err) {
        latestActiveRoadmapRef.current = currentRoadmap;
        notifyError(
          err instanceof Error ? err.message : "Failed to update weekly study hours.",
          "Update Failed"
        );
      } finally {
        setUpdatingProgress(false);
      }
    });
  };

  const handleConfirmResetProgress = async () => {
    await runSerializedRoadmapUpdate(async () => {
      const currentRoadmap = latestActiveRoadmapRef.current;
      const studentId = activeStudentIdRef.current;
      if (!currentRoadmap || !studentId || currentRoadmap.studentId !== studentId) return;

      const resetMilestones = currentRoadmap.milestones.map((m) => ({
        ...m,
        status: "not_started" as const,
        completedAtMs: null,
      }));
      const resetProgress = computeRoadmapProgress(
        resetMilestones,
        currentRoadmap.preferences.weeklyHours
      );

      latestActiveRoadmapRef.current = {
        ...currentRoadmap,
        milestones: resetMilestones,
        progressSummary: resetProgress,
      };

      setUpdatingProgress(true);
      try {
        await updateRoadmapProgress(studentId, currentRoadmap.id, {
          milestones: resetMilestones,
          preferences: currentRoadmap.preferences,
          progressSummary: resetProgress,
          totalEstimatedWeeks: currentRoadmap.totalEstimatedWeeks,
          totalEstimatedHours: currentRoadmap.totalEstimatedHours,
        });
        setConfirmResetOpen(false);
        notifyInfo("Reset milestone completion progress to 0%.", "Progress Reset");
      } catch (err) {
        latestActiveRoadmapRef.current = currentRoadmap;
        notifyError(
          err instanceof Error ? err.message : "Could not reset roadmap progress.",
          "Reset Failed"
        );
      } finally {
        setUpdatingProgress(false);
      }
    });
  };

  const handleDeleteRoadmap = async (roadmap: StudentLearningRoadmap) => {
    try {
      await deleteRoadmap(roadmap.studentId, roadmap.id);
      if (activeRoadmapId === roadmap.id) {
        const remaining = savedRoadmaps.filter((r) => r.id !== roadmap.id);
        setActiveRoadmapId(remaining[0]?.id ?? null);
        setConfirmResetOpen(false);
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
    handleJumpToMilestone(nextActionableMilestone.id, "Continue Learning");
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

      <div className="bg-[#15151C]/60 border border-white/[0.06] rounded-lg px-4 py-2.5 flex items-center justify-between text-xs text-[#A1A1AA]">
        <span>Roadmap progress and milestone notes are saved locally on this device.</span>
        <span className="text-[#A78BFA] font-medium">LocalStorage persistence active</span>
      </div>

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
            navigate("/students");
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
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <label
                  id="roadmap-student-select-label"
                  htmlFor="roadmap-student-select"
                  className="text-xs text-[#A1A1AA] whitespace-nowrap shrink-0"
                >
                  Switch Student:
                </label>
                <CustomSelect
                  id="roadmap-student-select"
                  labelledBy="roadmap-student-select-label"
                  value={selectedStudentId ?? ""}
                  options={studentSelectOptions}
                  searchable={students.length >= 6}
                  searchPlaceholder="Search students..."
                  size="sm"
                  align="right"
                  leadingIcon={Users}
                  className="w-full sm:w-[240px]"
                  panelClassName="sm:w-[300px]"
                  onChange={(nextValue) => {
                    const nextId = nextValue || null;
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
                />
              </div>

              {displayedRoadmap && nextActionableMilestone && (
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
                  id="roadmap-career-select-label"
                  htmlFor="roadmap-career-select"
                  className="block text-[11px] font-semibold tracking-wider uppercase text-[#A1A1AA]"
                >
                  SELECT TARGET CAREER
                </label>
                <CustomSelect
                  id="roadmap-career-select"
                  labelledBy="roadmap-career-select-label"
                  value={selectedCareerId}
                  options={careerSelectOptions}
                  searchable={true}
                  searchPlaceholder="Search career paths or skills..."
                  leadingIcon={Compass}
                  onChange={(nextCareerId) => {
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
                />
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
                    id="pref-level-label"
                    htmlFor="pref-level"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Learning Level
                  </label>
                  <CustomSelect
                    id="pref-level"
                    labelledBy="pref-level-label"
                    value={prefsDraft.learningLevel}
                    options={LEARNING_LEVEL_OPTIONS}
                    onChange={(nextLevel) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        learningLevel: nextLevel as LearningLevel,
                      }))
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    id="pref-format-label"
                    htmlFor="pref-format"
                    className="block text-xs font-medium text-[#A1A1AA]"
                  >
                    Learning Format Preference
                  </label>
                  <CustomSelect
                    id="pref-format"
                    labelledBy="pref-format-label"
                    value={prefsDraft.learningPreference}
                    options={LEARNING_FORMAT_OPTIONS}
                    onChange={(nextFormat) =>
                      setPrefsDraft((prev) => ({
                        ...prev,
                        learningPreference: nextFormat as LearningFormatPreference,
                      }))
                    }
                  />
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
                    disabled={generating || savingRoadmap}
                    onClick={() => void handleGenerateRoadmap(true)}
                    className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    Generate Deterministic Plan
                  </button>

                  <button
                    type="button"
                    disabled={generating || savingRoadmap}
                    onClick={() => void handleGenerateRoadmap(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {generating
                        ? "Generating Roadmap..."
                        : savingRoadmap
                          ? "Saving Roadmap..."
                          : "Generate Personalized Roadmap"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Distinct Generation & Firestore Save Lifecycle Status Banner */}
          {workflowStatus !== "idle" &&
            (workflowStatus !== "save_failed" || Boolean(unsavedDraftForStudent)) && (
            <section
              aria-live="polite"
              className={`rounded-xl border px-5 py-4 flex flex-col gap-3 ${
                workflowStatus === "save_failed"
                  ? "bg-red-950/25 border-red-500/40"
                  : workflowStatus === "saved"
                    ? "bg-emerald-950/20 border-emerald-500/35"
                    : "bg-[#15151C] border-[#7C3AED]/40"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {workflowStatus === "generating" || workflowStatus === "generated_saving" ? (
                    <span className="w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square shrink-0 flex-none rounded-full bg-[#7C3AED]/15 border border-[#7C3AED]/40 flex items-center justify-center">
                      <Loader2 className="w-3.5 h-3.5 text-[#A78BFA] animate-spin shrink-0" />
                    </span>
                  ) : workflowStatus === "saved" ? (
                    <span className="w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square shrink-0 flex-none rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </span>
                  ) : (
                    <span className="w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square shrink-0 flex-none rounded-full bg-red-500/15 border border-red-400/40 flex items-center justify-center">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    </span>
                  )}

                  <div className="space-y-1 text-xs min-w-0">
                    <p className="font-semibold text-[#F4F4F6]">
                      {workflowStatus === "generating" && "Generating personalized roadmap..."}
                      {workflowStatus === "generated_saving" &&
                        "Roadmap generated · Saving roadmap to Cloud Firestore..."}
                      {workflowStatus === "saved" &&
                        "Roadmap generated · Roadmap saved to Cloud Firestore."}
                      {workflowStatus === "save_failed" &&
                        "Roadmap generated · Save failed (generated plan preserved below)"}
                    </p>

                    {workflowStatus === "save_failed" && saveErrorDetail && (
                      <div className="space-y-1 text-red-200/90">
                        <p>
                          Firestore error:{" "}
                          <span className="font-mono-tabular text-red-100">
                            {saveErrorDetail.message}
                          </span>
                        </p>
                        {saveErrorDetail.path && (
                          <p className="text-[11px] text-red-200/80 font-mono-tabular">
                            Operation: {saveErrorDetail.operationType ?? "create"} · Path:{" "}
                            {saveErrorDetail.path}
                          </p>
                        )}
                        {ownershipDiag && (
                          <div className="space-y-1 text-[11px] text-[#E4E4E7] font-mono-tabular">
                            <p>
                              Target: {ownershipDiag.firebaseProjectId} /{" "}
                              {ownershipDiag.firestoreDatabaseId}
                            </p>
                            <p>
                              Auth · uid: {ownershipDiag.authUid ?? "none"} · emailVerified:{" "}
                              {ownershipDiag.emailVerified === null
                                ? "unknown"
                                : String(ownershipDiag.emailVerified)}{" "}
                              · parentReadable: {String(ownershipDiag.readable)} ·
                              studentOwnerMatch:{" "}
                              {ownershipDiag.studentOwnerMatchesAuthUid === null
                                ? "unverified"
                                : String(ownershipDiag.studentOwnerMatchesAuthUid)}{" "}
                              · payloadOwnerMatch:{" "}
                              {String(ownershipDiag.payloadOwnerMatchesAuthUid)}
                              {ownershipDiag.readError
                                ? ` · parentReadError: ${ownershipDiag.readError}`
                                : ""}
                            </p>
                            {ownershipDiag.payloadValidation && (
                              <p
                                className={
                                  ownershipDiag.payloadValidation.valid
                                    ? "text-emerald-300"
                                    : "text-amber-300"
                                }
                              >
                                Rules pre-flight:{" "}
                                {ownershipDiag.payloadValidation.valid
                                  ? "all payload & email checks passed locally"
                                  : `failed checks -> ${ownershipDiag.payloadValidation.failedChecks.join(", ")}`}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {workflowStatus === "save_failed" && unsavedDraftForStudent && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={savingRoadmap}
                      onClick={() => void handleRetrySaveDraft()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{savingRoadmap ? "Saving..." : "Retry Save to Firestore"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={savingRoadmap}
                      onClick={() => {
                        setUnsavedDraft(null);
                        setPreviewUnsaved(false);
                        setWorkflowStatus("idle");
                        setSaveErrorDetail(null);
                        setOwnershipDiag(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer whitespace-nowrap"
                    >
                      Discard Draft
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Active Roadmap Workspace OR Empty State */}
          {!displayedRoadmap || !activeProgress ? (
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
                      {isUnsavedPreview && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-[11px] font-medium text-amber-200">
                          Unsaved Draft (Not Yet in Firestore)
                        </span>
                      )}
                      <span className="text-[#D4AF37] font-medium">
                        {displayedRoadmap.careerTitle}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {displayedRoadmap.generationMode === "gemini"
                          ? `Gemini (${displayedRoadmap.modelUsed})`
                          : "Deterministic Engine"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{displayedRoadmap.preferences.learningLevel}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-[#F4F4F6] truncate">
                      {displayedRoadmap.title}
                    </h2>
                    <p className="text-xs text-[#71717A]">
                      {displayedRoadmap.skillGapSummary.dataSourcesSummary}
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
                        disabled={isUnsavedPreview}
                        value={weeklyHoursEdit}
                        onChange={(e) =>
                          setWeeklyHoursEdit(
                            Math.min(80, Math.max(1, Number(e.target.value) || 1))
                          )
                        }
                        className="w-16 bg-[#0E0E12] border border-white/[0.1] rounded-lg px-2 py-1 text-xs font-mono-tabular text-[#F4F4F6] focus:outline-none focus:border-[#7C3AED] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={
                          isUnsavedPreview ||
                          updatingProgress ||
                          weeklyHoursEdit === displayedRoadmap.preferences.weeklyHours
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
                          disabled={updatingProgress || isUnsavedPreview}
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
                          isUnsavedPreview ||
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
                    <span className="w-7 h-7 min-w-[1.75rem] min-h-[1.75rem] aspect-square shrink-0 flex-none rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </span>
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
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[#F4F4F6]">
                      Stage-Based Learning Milestones
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Expand any milestone for exercises, mini projects, verified resource links,
                      and personal study notes
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
                    <div className="flex items-center gap-2">
                      <label
                        id="milestone-stage-filter-label"
                        htmlFor="milestone-stage-filter"
                        className="text-xs text-[#A1A1AA] whitespace-nowrap"
                      >
                        Stage:
                      </label>
                      <CustomSelect
                        id="milestone-stage-filter"
                        labelledBy="milestone-stage-filter-label"
                        value={stageFilter}
                        size="sm"
                        align="right"
                        className="w-[210px]"
                        panelClassName="w-[280px] max-w-[calc(100vw-2rem)]"
                        options={stageFilterOptions}
                        onChange={(nextStage) => setStageFilter(nextStage)}
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        id="milestone-status-filter-label"
                        htmlFor="milestone-status-filter"
                        className="text-xs text-[#A1A1AA] whitespace-nowrap"
                      >
                        Status:
                      </label>
                      <CustomSelect
                        id="milestone-status-filter"
                        labelledBy="milestone-status-filter-label"
                        value={milestoneFilter}
                        size="sm"
                        align="right"
                        className="w-[180px]"
                        panelClassName="w-[240px] max-w-[calc(100vw-2rem)]"
                        options={[
                          {
                            value: "all",
                            label: `All (${displayedRoadmap.milestones.length})`,
                            description: "Show every milestone across all stages",
                          },
                          {
                            value: "remaining",
                            label: `Remaining (${activeProgress.remainingMilestones})`,
                            description: "Not started or currently in progress",
                          },
                          {
                            value: "in_progress",
                            label: `In Progress (${activeProgress.inProgressMilestones})`,
                            description: "Milestones actively underway",
                          },
                          {
                            value: "completed",
                            label: `Completed (${activeProgress.completedMilestones})`,
                            description: "Finished milestones and unlocked skills",
                          },
                        ]}
                        onChange={(nextFilter) =>
                          setMilestoneFilter(nextFilter as MilestoneFilter)
                        }
                      />
                    </div>
                  </div>
                </div>

                {(() => {
                  const visibleStages = displayedRoadmap.stages.filter((stage) => {
                    if (stageFilter !== "all" && stage.id !== stageFilter) return false;
                    const stageMilestonesAll = displayedRoadmap.milestones.filter(
                      (m) => m.stageId === stage.id
                    );
                    const filteredMilestones = stageMilestonesAll.filter((m) => {
                      if (milestoneFilter === "all") return true;
                      if (milestoneFilter === "remaining") return m.status !== "completed";
                      return m.status === milestoneFilter;
                    });
                    return filteredMilestones.length > 0 || (milestoneFilter === "all" && stageFilter === "all");
                  });

                  if (visibleStages.length === 0) {
                    return (
                      <div className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 text-center space-y-2">
                        <p className="text-sm font-medium text-[#F4F4F6]">
                          No milestones match the active Stage &amp; Status filters
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStageFilter("all");
                            setMilestoneFilter("all");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#A78BFA] cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-5">
                      {visibleStages.map((stage) => {
                        const stageMilestonesAll = displayedRoadmap.milestones.filter(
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
                              {filteredMilestones.map((ms) => {
                                const prereq = prerequisiteInfo[ms.id];
                                const blockingId = prereq?.blockingMilestoneId;
                                return (
                                  <MilestoneAccordionRow
                                    key={`${activeRoadmap?.id ?? "draft"}-${ms.id}`}
                                    milestone={ms}
                                    expanded={Boolean(expandedMilestoneIds[ms.id])}
                                    busy={updatingProgress || isUnsavedPreview}
                                    unlocked={prereq ? prereq.unlocked : true}
                                    blockingPrerequisiteLabel={
                                      prereq?.blockingPrerequisiteLabel ?? null
                                    }
                                    onJumpToPrerequisite={
                                      blockingId
                                        ? () =>
                                            handleJumpToMilestone(
                                              blockingId,
                                              "Prerequisite Milestone"
                                            )
                                        : undefined
                                    }
                                    onToggleExpand={() =>
                                      setExpandedMilestoneIds((prev) => ({
                                        ...prev,
                                        [ms.id]: !prev[ms.id],
                                      }))
                                    }
                                    onChangeStatus={(status) =>
                                      void handleMilestoneStatusChange(ms.id, status)
                                    }
                                    onSaveNotes={(notes) =>
                                      handleSaveMilestoneNotes(ms.id, notes)
                                    }
                                  />
                                );
                              })}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  );
                })()}
              </section>

              {/* Final Portfolio Capstone Specification */}
              <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#D4AF37]" />
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Final Portfolio Project: {displayedRoadmap.portfolioCapstone.title}
                    </h2>
                  </div>
                  <span className="text-xs text-[#A78BFA]">
                    {displayedRoadmap.portfolioCapstone.skillsApplied.join(" · ")}
                  </span>
                </div>

                <p className="text-sm text-[#E4E4E7] leading-relaxed">
                  {displayedRoadmap.portfolioCapstone.description}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-[#F4F4F6]">Required Deliverables</p>
                    <ul className="space-y-1.5 text-[#A1A1AA] list-disc list-inside">
                      {displayedRoadmap.portfolioCapstone.deliverables.map((d, i) => (
                        <li key={`del-${i}`} className="leading-relaxed">
                          {d}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-[#F4F4F6]">Evaluation Criteria</p>
                    <ul className="space-y-1.5 text-[#A1A1AA] list-disc list-inside">
                      {displayedRoadmap.portfolioCapstone.evaluationCriteria.map((c, i) => (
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
                  Persisted locally per signed-in account with live milestone progress across sessions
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
                                  setPreviewUnsaved(false);
                                  setActiveRoadmapId(item.id);
                                  setMilestoneFilter("all");
                                  setStageFilter("all");
                                  setExpandedMilestoneIds({});
                                  setConfirmResetOpen(false);
                                  notifyInfo(`Loaded "${item.title}".`, "Roadmap Loaded");
                                }}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                                  isActive && !isUnsavedPreview
                                    ? "bg-[#7C3AED]/25 text-[#F4F4F6] border border-[#7C3AED]/40"
                                    : "bg-white/[0.05] hover:bg-white/[0.1] text-[#A1A1AA] hover:text-[#F4F4F6]"
                                }`}
                              >
                                {isActive && !isUnsavedPreview ? "Active" : "Load"}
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

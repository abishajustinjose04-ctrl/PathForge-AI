import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  CreateLearningRoadmapInput,
  UpdateLearningRoadmapProgressInput,
} from "../lib/firestoreService";
import type { StudentLearningRoadmap } from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

interface LearningRoadmapsContextValue {
  roadmapsByStudent: Record<string, StudentLearningRoadmap[]>;
  allRoadmaps: StudentLearningRoadmap[];
  loading: boolean;
  error: string | null;
  getRoadmapsForStudent: (studentId: string | null) => StudentLearningRoadmap[];
  saveRoadmap: (studentId: string, input: CreateLearningRoadmapInput) => Promise<string>;
  updateRoadmapProgress: (
    studentId: string,
    roadmapId: string,
    input: UpdateLearningRoadmapProgressInput
  ) => Promise<void>;
  deleteRoadmap: (studentId: string, roadmapId: string) => Promise<void>;
  retryLoad: () => void;
}

const LearningRoadmapsContext = createContext<
  LearningRoadmapsContextValue | undefined
>(undefined);

const STORAGE_KEY_PREFIX = "pathforge_learning_roadmaps";

export function LearningRoadmapsProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? "anonymous";

  const [roadmapsByStudent, setRoadmapsByStudent] = useState<
    Record<string, StudentLearningRoadmap[]>
  >({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const studentIdsKey = useMemo(
    () => students.map((s) => s.id).join(","),
    [students]
  );

  useEffect(() => {
    if (!authReady || studentsLoading) {
      return;
    }

    setLoading(true);
    try {
      const storageKey = `${STORAGE_KEY_PREFIX}_${uid}`;
      const raw = localStorage.getItem(storageKey);
      const parsedMap: Record<string, StudentLearningRoadmap[]> = raw ? JSON.parse(raw) : {};

      const restoredMap: Record<string, StudentLearningRoadmap[]> = {};
      for (const student of students) {
        const list = parsedMap[student.id] || [];
        restoredMap[student.id] = list.map((item) => ({
          ...item,
          createdAt:
            item.createdAt && typeof (item.createdAt as any).toMillis === "function"
              ? item.createdAt
              : ({ toMillis: () => (item.createdAt as any)?.ms || Date.now() } as any),
          updatedAt:
            item.updatedAt && typeof (item.updatedAt as any).toMillis === "function"
              ? item.updatedAt
              : ({ toMillis: () => (item.updatedAt as any)?.ms || Date.now() } as any),
        }));
      }
      setRoadmapsByStudent(restoredMap);
      setError(null);
    } catch (err) {
      console.error("Failed to load local learning roadmaps:", err);
      setError("Failed to load learning roadmaps from local storage.");
    } finally {
      setLoading(false);
    }
  }, [authReady, uid, studentIdsKey, studentsLoading, refreshTick, students]);

  const persistMap = (newMap: Record<string, StudentLearningRoadmap[]>) => {
    try {
      const storageKey = `${STORAGE_KEY_PREFIX}_${uid}`;
      localStorage.setItem(storageKey, JSON.stringify(newMap));
    } catch (err) {
      console.error("Failed to save learning roadmaps to local storage:", err);
    }
  };

  const saveRoadmap = useCallback(
    async (studentId: string, input: CreateLearningRoadmapInput): Promise<string> => {
      const roadmapId = `roadmap_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const nowMs = Date.now();
      const newRoadmap: StudentLearningRoadmap = {
        id: roadmapId,
        ownerId: uid,
        studentId,
        careerId: input.careerId,
        careerTitle: input.careerTitle,
        title: input.title,
        generationMode: input.generationMode,
        modelUsed: input.modelUsed,
        preferences: input.preferences,
        skillGapSummary: input.skillGapSummary,
        stages: input.stages,
        milestones: input.milestones,
        resourceIds: input.resourceIds,
        portfolioCapstone: input.portfolioCapstone,
        totalEstimatedWeeks: input.totalEstimatedWeeks,
        totalEstimatedHours: input.totalEstimatedHours,
        progressSummary: input.progressSummary,
        createdAt: { toMillis: () => nowMs } as any,
        updatedAt: { toMillis: () => nowMs } as any,
      };

      setRoadmapsByStudent((prev) => {
        const studentList = prev[studentId] || [];
        const nextList = [newRoadmap, ...studentList];
        const updated = { ...prev, [studentId]: nextList };
        persistMap(updated);
        return updated;
      });

      return roadmapId;
    },
    [uid]
  );

  const updateRoadmapProgress = useCallback(
    async (
      studentId: string,
      roadmapId: string,
      input: UpdateLearningRoadmapProgressInput
    ): Promise<void> => {
      const nowMs = Date.now();
      setRoadmapsByStudent((prev) => {
        const studentList = prev[studentId] || [];
        const nextList = studentList.map((rm) => {
          if (rm.id !== roadmapId) return rm;
          return {
            ...rm,
            milestones: input.milestones,
            preferences: input.preferences,
            progressSummary: input.progressSummary,
            totalEstimatedWeeks: input.totalEstimatedWeeks,
            totalEstimatedHours: input.totalEstimatedHours,
            updatedAt: { toMillis: () => nowMs } as any,
          };
        });
        const updated = { ...prev, [studentId]: nextList };
        persistMap(updated);
        return updated;
      });
    },
    [uid]
  );

  const deleteRoadmap = useCallback(
    async (studentId: string, roadmapId: string): Promise<void> => {
      setRoadmapsByStudent((prev) => {
        const studentList = prev[studentId] || [];
        const nextList = studentList.filter((rm) => rm.id !== roadmapId);
        const updated = { ...prev, [studentId]: nextList };
        persistMap(updated);
        return updated;
      });
    },
    [uid]
  );

  const getRoadmapsForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return roadmapsByStudent[studentId] ?? [];
    },
    [roadmapsByStudent]
  );

  const allRoadmaps = useMemo(() => {
    const merged = Object.values(roadmapsByStudent).flat();
    return merged.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  }, [roadmapsByStudent]);

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<LearningRoadmapsContextValue>(
    () => ({
      roadmapsByStudent,
      allRoadmaps,
      loading,
      error,
      getRoadmapsForStudent,
      saveRoadmap,
      updateRoadmapProgress,
      deleteRoadmap,
      retryLoad,
    }),
    [
      roadmapsByStudent,
      allRoadmaps,
      loading,
      error,
      getRoadmapsForStudent,
      saveRoadmap,
      updateRoadmapProgress,
      deleteRoadmap,
      retryLoad,
    ]
  );

  return (
    <LearningRoadmapsContext.Provider value={value}>
      {children}
    </LearningRoadmapsContext.Provider>
  );
}

export function useLearningRoadmaps(): LearningRoadmapsContextValue {
  const ctx = useContext(LearningRoadmapsContext);
  if (!ctx) {
    throw new Error("useLearningRoadmaps must be used within a LearningRoadmapsProvider.");
  }
  return ctx;
}

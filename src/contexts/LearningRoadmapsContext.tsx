import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createLearningRoadmapRecord,
  deleteLearningRoadmapRecord,
  listStudentLearningRoadmaps,
  updateLearningRoadmapProgressRecord,
  type CreateLearningRoadmapInput,
  type UpdateLearningRoadmapProgressInput,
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

export function LearningRoadmapsProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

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
    if (!authReady || !uid || studentsLoading) {
      if (!authReady || !uid) {
        setRoadmapsByStudent({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setRoadmapsByStudent({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const items = await listStudentLearningRoadmaps(uid, student.id);
        return [student.id, items] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, StudentLearningRoadmap[]> = {};
        for (const [id, items] of entries) {
          map[id] = items;
        }
        setRoadmapsByStudent(map);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load learning roadmaps from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshSingleStudent = useCallback(
    async (studentId: string, preferTopId?: string) => {
      if (!uid) return;
      const items = await listStudentLearningRoadmaps(uid, studentId);
      const sorted = preferTopId
        ? [...items].sort((a, b) => {
            if (a.id === preferTopId && !a.createdAt?.toMillis?.()) return -1;
            if (b.id === preferTopId && !b.createdAt?.toMillis?.()) return 1;
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          })
        : items;
      setRoadmapsByStudent((prev) => ({
        ...prev,
        [studentId]: sorted,
      }));
    },
    [uid]
  );

  const saveRoadmap = useCallback(
    async (studentId: string, input: CreateLearningRoadmapInput) => {
      if (!uid) {
        throw new Error("Authentication required to save a learning roadmap.");
      }
      const id = await createLearningRoadmapRecord(uid, studentId, input);
      await refreshSingleStudent(studentId, id);
      return id;
    },
    [uid, refreshSingleStudent]
  );

  const updateRoadmapProgress = useCallback(
    async (
      studentId: string,
      roadmapId: string,
      input: UpdateLearningRoadmapProgressInput
    ) => {
      if (!uid) {
        throw new Error("Authentication required to update learning roadmap progress.");
      }
      await updateLearningRoadmapProgressRecord(studentId, roadmapId, input);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const deleteRoadmap = useCallback(
    async (studentId: string, roadmapId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete a learning roadmap.");
      }
      await deleteLearningRoadmapRecord(studentId, roadmapId);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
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

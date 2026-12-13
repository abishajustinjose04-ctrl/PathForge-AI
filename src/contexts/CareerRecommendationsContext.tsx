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
  attachCareerAiExplanationRecord,
  createCareerRecommendationRecord,
  deleteCareerRecommendationRecord,
  listStudentCareerRecommendations,
  type CreateCareerRecommendationInput,
} from "../lib/firestoreService";
import type {
  CareerAiExplanationPayload,
  StudentCareerRecommendation,
} from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

interface CareerRecommendationsContextValue {
  recommendationsByStudent: Record<string, StudentCareerRecommendation[]>;
  allRecommendations: StudentCareerRecommendation[];
  loading: boolean;
  error: string | null;
  getRecommendationsForStudent: (studentId: string | null) => StudentCareerRecommendation[];
  saveRecommendation: (
    studentId: string,
    input: CreateCareerRecommendationInput
  ) => Promise<string>;
  attachAiExplanation: (
    studentId: string,
    recommendationId: string,
    aiExplanation: CareerAiExplanationPayload
  ) => Promise<void>;
  deleteRecommendation: (studentId: string, recommendationId: string) => Promise<void>;
  retryLoad: () => void;
}

const CareerRecommendationsContext = createContext<
  CareerRecommendationsContextValue | undefined
>(undefined);

export function CareerRecommendationsProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

  const [recommendationsByStudent, setRecommendationsByStudent] = useState<
    Record<string, StudentCareerRecommendation[]>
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
        setRecommendationsByStudent({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setRecommendationsByStudent({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const items = await listStudentCareerRecommendations(uid, student.id);
        return [student.id, items] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, StudentCareerRecommendation[]> = {};
        for (const [id, items] of entries) {
          map[id] = items;
        }
        setRecommendationsByStudent(map);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load saved career recommendations from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshSingleStudent = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentCareerRecommendations(uid, studentId);
      setRecommendationsByStudent((prev) => ({
        ...prev,
        [studentId]: items,
      }));
    },
    [uid]
  );

  const saveRecommendation = useCallback(
    async (studentId: string, input: CreateCareerRecommendationInput) => {
      if (!uid) {
        throw new Error("Authentication required to save career recommendations.");
      }
      const id = await createCareerRecommendationRecord(uid, studentId, input);
      await refreshSingleStudent(studentId);
      return id;
    },
    [uid, refreshSingleStudent]
  );

  const attachAiExplanation = useCallback(
    async (
      studentId: string,
      recommendationId: string,
      aiExplanation: CareerAiExplanationPayload
    ) => {
      if (!uid) {
        throw new Error("Authentication required to update career explanation.");
      }
      await attachCareerAiExplanationRecord(studentId, recommendationId, aiExplanation);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const deleteRecommendation = useCallback(
    async (studentId: string, recommendationId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete career recommendation.");
      }
      await deleteCareerRecommendationRecord(studentId, recommendationId);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const getRecommendationsForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return recommendationsByStudent[studentId] ?? [];
    },
    [recommendationsByStudent]
  );

  const allRecommendations = useMemo(() => {
    const merged = Object.values(recommendationsByStudent).flat();
    return merged.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  }, [recommendationsByStudent]);

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<CareerRecommendationsContextValue>(
    () => ({
      recommendationsByStudent,
      allRecommendations,
      loading,
      error,
      getRecommendationsForStudent,
      saveRecommendation,
      attachAiExplanation,
      deleteRecommendation,
      retryLoad,
    }),
    [
      recommendationsByStudent,
      allRecommendations,
      loading,
      error,
      getRecommendationsForStudent,
      saveRecommendation,
      attachAiExplanation,
      deleteRecommendation,
      retryLoad,
    ]
  );

  return (
    <CareerRecommendationsContext.Provider value={value}>
      {children}
    </CareerRecommendationsContext.Provider>
  );
}

export function useCareerRecommendations(): CareerRecommendationsContextValue {
  const ctx = useContext(CareerRecommendationsContext);
  if (!ctx) {
    throw new Error(
      "useCareerRecommendations must be used within a CareerRecommendationsProvider."
    );
  }
  return ctx;
}

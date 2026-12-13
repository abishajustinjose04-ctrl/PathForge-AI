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
  createAssessmentRecord,
  deleteAssessmentRecord,
  listStudentAssessments,
  updateAssessmentRecord,
} from "../lib/firestoreService";
import type { StudentAssessment, StudentAssessmentInput } from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

interface AssessmentsContextValue {
  assessmentsByStudent: Record<string, StudentAssessment[]>;
  allAssessments: StudentAssessment[];
  loading: boolean;
  error: string | null;
  getAssessmentsForStudent: (studentId: string | null) => StudentAssessment[];
  addAssessment: (studentId: string, input: StudentAssessmentInput) => Promise<string>;
  updateAssessment: (
    studentId: string,
    assessmentId: string,
    input: StudentAssessmentInput
  ) => Promise<void>;
  deleteAssessment: (studentId: string, assessmentId: string) => Promise<void>;
  retryLoad: () => void;
}

const AssessmentsContext = createContext<AssessmentsContextValue | undefined>(undefined);

export function AssessmentsProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

  const [assessmentsByStudent, setAssessmentsByStudent] = useState<
    Record<string, StudentAssessment[]>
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
        setAssessmentsByStudent({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setAssessmentsByStudent({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const items = await listStudentAssessments(uid, student.id);
        return [student.id, items] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, StudentAssessment[]> = {};
        for (const [id, items] of entries) {
          map[id] = items;
        }
        setAssessmentsByStudent(map);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load student assessments from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshSingleStudent = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentAssessments(uid, studentId);
      setAssessmentsByStudent((prev) => ({
        ...prev,
        [studentId]: items,
      }));
    },
    [uid]
  );

  const addAssessment = useCallback(
    async (studentId: string, input: StudentAssessmentInput) => {
      if (!uid) {
        throw new Error("Authentication required to save an assessment.");
      }
      const id = await createAssessmentRecord(uid, studentId, input);
      await refreshSingleStudent(studentId);
      return id;
    },
    [uid, refreshSingleStudent]
  );

  const updateAssessment = useCallback(
    async (studentId: string, assessmentId: string, input: StudentAssessmentInput) => {
      if (!uid) {
        throw new Error("Authentication required to update an assessment.");
      }
      await updateAssessmentRecord(studentId, assessmentId, input);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const deleteAssessment = useCallback(
    async (studentId: string, assessmentId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete an assessment.");
      }
      await deleteAssessmentRecord(studentId, assessmentId);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const getAssessmentsForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return assessmentsByStudent[studentId] ?? [];
    },
    [assessmentsByStudent]
  );

  const allAssessments = useMemo(() => {
    const merged = Object.values(assessmentsByStudent).flat();
    return merged.sort((a, b) => {
      const dateDiff = b.assessmentDate.localeCompare(a.assessmentDate);
      if (dateDiff !== 0) return dateDiff;
      return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    });
  }, [assessmentsByStudent]);

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<AssessmentsContextValue>(
    () => ({
      assessmentsByStudent,
      allAssessments,
      loading,
      error,
      getAssessmentsForStudent,
      addAssessment,
      updateAssessment,
      deleteAssessment,
      retryLoad,
    }),
    [
      assessmentsByStudent,
      allAssessments,
      loading,
      error,
      getAssessmentsForStudent,
      addAssessment,
      updateAssessment,
      deleteAssessment,
      retryLoad,
    ]
  );

  return (
    <AssessmentsContext.Provider value={value}>{children}</AssessmentsContext.Provider>
  );
}

export function useAssessments(): AssessmentsContextValue {
  const ctx = useContext(AssessmentsContext);
  if (!ctx) {
    throw new Error("useAssessments must be used within an AssessmentsProvider.");
  }
  return ctx;
}

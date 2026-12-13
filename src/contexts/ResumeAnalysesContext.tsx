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
  createResumeAnalysisRecord,
  deleteResumeAnalysisRecord,
  listStudentResumeAnalyses,
  type CreateResumeAnalysisInput,
} from "../lib/firestoreService";
import type {
  ResumeSoftSkill,
  ResumeTechnicalSkill,
  StudentResumeAnalysis,
} from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

export interface StudentExtractedSkillsSummary {
  analysisId: string;
  fileName: string;
  targetRole?: string;
  technicalSkills: ResumeTechnicalSkill[];
  softSkills: ResumeSoftSkill[];
  flatSkills: string[];
  createdAtMillis: number;
}

interface ResumeAnalysesContextValue {
  analysesByStudent: Record<string, StudentResumeAnalysis[]>;
  allAnalyses: StudentResumeAnalysis[];
  loading: boolean;
  error: string | null;
  getAnalysesForStudent: (studentId: string | null) => StudentResumeAnalysis[];
  getLatestSkillsForStudent: (studentId: string | null) => StudentExtractedSkillsSummary | null;
  saveAnalysis: (studentId: string, input: CreateResumeAnalysisInput) => Promise<string>;
  deleteAnalysis: (studentId: string, analysisId: string) => Promise<void>;
  retryLoad: () => void;
}

const ResumeAnalysesContext = createContext<ResumeAnalysesContextValue | undefined>(undefined);

export function ResumeAnalysesProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

  const [analysesByStudent, setAnalysesByStudent] = useState<
    Record<string, StudentResumeAnalysis[]>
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
        setAnalysesByStudent({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setAnalysesByStudent({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const items = await listStudentResumeAnalyses(uid, student.id);
        return [student.id, items] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, StudentResumeAnalysis[]> = {};
        for (const [id, items] of entries) {
          map[id] = items;
        }
        setAnalysesByStudent(map);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load saved resume analyses from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshSingleStudent = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentResumeAnalyses(uid, studentId);
      setAnalysesByStudent((prev) => ({
        ...prev,
        [studentId]: items,
      }));
    },
    [uid]
  );

  const saveAnalysis = useCallback(
    async (studentId: string, input: CreateResumeAnalysisInput) => {
      if (!uid) {
        throw new Error("Authentication required to save a resume analysis.");
      }
      const id = await createResumeAnalysisRecord(uid, studentId, input);
      await refreshSingleStudent(studentId);
      return id;
    },
    [uid, refreshSingleStudent]
  );

  const deleteAnalysis = useCallback(
    async (studentId: string, analysisId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete a resume analysis.");
      }
      await deleteResumeAnalysisRecord(studentId, analysisId);
      await refreshSingleStudent(studentId);
    },
    [uid, refreshSingleStudent]
  );

  const getAnalysesForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return analysesByStudent[studentId] ?? [];
    },
    [analysesByStudent]
  );

  const getLatestSkillsForStudent = useCallback(
    (studentId: string | null): StudentExtractedSkillsSummary | null => {
      if (!studentId) return null;
      const latest = (analysesByStudent[studentId] ?? [])[0];
      if (!latest) return null;
      return {
        analysisId: latest.id,
        fileName: latest.fileName,
        targetRole: latest.targetRole,
        technicalSkills: latest.technicalSkills ?? [],
        softSkills: latest.softSkills ?? [],
        flatSkills: latest.flatSkills ?? [],
        createdAtMillis: latest.createdAt?.toMillis?.() ?? 0,
      };
    },
    [analysesByStudent]
  );

  const allAnalyses = useMemo(() => {
    const merged = Object.values(analysesByStudent).flat();
    return merged.sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  }, [analysesByStudent]);

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<ResumeAnalysesContextValue>(
    () => ({
      analysesByStudent,
      allAnalyses,
      loading,
      error,
      getAnalysesForStudent,
      getLatestSkillsForStudent,
      saveAnalysis,
      deleteAnalysis,
      retryLoad,
    }),
    [
      analysesByStudent,
      allAnalyses,
      loading,
      error,
      getAnalysesForStudent,
      getLatestSkillsForStudent,
      saveAnalysis,
      deleteAnalysis,
      retryLoad,
    ]
  );

  return (
    <ResumeAnalysesContext.Provider value={value}>
      {children}
    </ResumeAnalysesContext.Provider>
  );
}

export function useResumeAnalyses(): ResumeAnalysesContextValue {
  const ctx = useContext(ResumeAnalysesContext);
  if (!ctx) {
    throw new Error("useResumeAnalyses must be used within a ResumeAnalysesProvider.");
  }
  return ctx;
}

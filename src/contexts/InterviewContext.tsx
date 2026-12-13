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
  buildInterviewPracticeSessionPayload,
  buildInterviewQuestionSetPayload,
  buildMockInterviewPayload,
  buildInterviewEvaluationPayload,
  createInterviewEvaluationRecord,
  createInterviewPracticeSessionRecord,
  createInterviewQuestionSetRecord,
  createMockInterviewRecord,
  deleteInterviewEvaluationRecord,
  deleteInterviewPracticeSessionRecord,
  deleteInterviewQuestionSetRecord,
  deleteMockInterviewRecord,
  listStudentInterviewEvaluations,
  listStudentInterviewPracticeSessions,
  listStudentInterviewQuestionSets,
  listStudentMockInterviews,
  updateInterviewPracticeSessionRecord,
  updateMockInterviewRecord,
} from "../lib/firestoreService";
import type {
  MockInterviewReport,
  MockInterviewTurn,
  PracticeQuestionAttempt,
  StudentInterviewEvaluation,
  StudentInterviewPracticeSession,
  StudentInterviewQuestionSet,
  StudentMockInterview,
} from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

interface InterviewContextValue {
  questionSetsByStudent: Record<string, StudentInterviewQuestionSet[]>;
  practiceSessionsByStudent: Record<string, StudentInterviewPracticeSession[]>;
  mockInterviewsByStudent: Record<string, StudentMockInterview[]>;
  evaluationsByStudent: Record<string, StudentInterviewEvaluation[]>;
  loading: boolean;
  error: string | null;
  getQuestionSetsForStudent: (studentId: string | null) => StudentInterviewQuestionSet[];
  getPracticeSessionsForStudent: (studentId: string | null) => StudentInterviewPracticeSession[];
  getMockInterviewsForStudent: (studentId: string | null) => StudentMockInterview[];
  getEvaluationsForStudent: (studentId: string | null) => StudentInterviewEvaluation[];
  createQuestionSet: (
    studentId: string,
    input: Parameters<typeof buildInterviewQuestionSetPayload>[2]
  ) => Promise<string>;
  deleteQuestionSet: (studentId: string, questionSetId: string) => Promise<void>;
  createPracticeSession: (
    studentId: string,
    input: Parameters<typeof buildInterviewPracticeSessionPayload>[2]
  ) => Promise<string>;
  updatePracticeSession: (
    studentId: string,
    sessionId: string,
    input: {
      attempts: PracticeQuestionAttempt[];
      evaluatedCount: number;
      averageScore: number | null;
      status: "in_progress" | "completed";
      completedAtMs: number | null;
    }
  ) => Promise<void>;
  deletePracticeSession: (studentId: string, sessionId: string) => Promise<void>;
  createEvaluation: (
    studentId: string,
    input: Parameters<typeof buildInterviewEvaluationPayload>[2]
  ) => Promise<string>;
  deleteEvaluation: (studentId: string, evaluationId: string) => Promise<void>;
  createMockInterview: (
    studentId: string,
    input: Parameters<typeof buildMockInterviewPayload>[2]
  ) => Promise<string>;
  updateMockInterview: (
    studentId: string,
    mockId: string,
    input: {
      turns: MockInterviewTurn[];
      currentQuestionIndex: number;
      status: "in_progress" | "completed" | "exited";
      report: MockInterviewReport | null;
      completedAtMs: number | null;
    }
  ) => Promise<void>;
  deleteMockInterview: (studentId: string, mockId: string) => Promise<void>;
  retryLoad: () => void;
}

const InterviewContext = createContext<InterviewContextValue | undefined>(undefined);

export function InterviewProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

  const [questionSetsByStudent, setQuestionSetsByStudent] = useState<
    Record<string, StudentInterviewQuestionSet[]>
  >({});
  const [practiceSessionsByStudent, setPracticeSessionsByStudent] = useState<
    Record<string, StudentInterviewPracticeSession[]>
  >({});
  const [mockInterviewsByStudent, setMockInterviewsByStudent] = useState<
    Record<string, StudentMockInterview[]>
  >({});
  const [evaluationsByStudent, setEvaluationsByStudent] = useState<
    Record<string, StudentInterviewEvaluation[]>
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
        setQuestionSetsByStudent({});
        setPracticeSessionsByStudent({});
        setMockInterviewsByStudent({});
        setEvaluationsByStudent({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setQuestionSetsByStudent({});
      setPracticeSessionsByStudent({});
      setMockInterviewsByStudent({});
      setEvaluationsByStudent({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const [qSets, pSessions, mocks, evals] = await Promise.all([
          listStudentInterviewQuestionSets(uid, student.id),
          listStudentInterviewPracticeSessions(uid, student.id),
          listStudentMockInterviews(uid, student.id),
          listStudentInterviewEvaluations(uid, student.id),
        ]);
        return { studentId: student.id, qSets, pSessions, mocks, evals };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const qMap: Record<string, StudentInterviewQuestionSet[]> = {};
        const pMap: Record<string, StudentInterviewPracticeSession[]> = {};
        const mMap: Record<string, StudentMockInterview[]> = {};
        const eMap: Record<string, StudentInterviewEvaluation[]> = {};
        for (const r of results) {
          qMap[r.studentId] = r.qSets;
          pMap[r.studentId] = r.pSessions;
          mMap[r.studentId] = r.mocks;
          eMap[r.studentId] = r.evals;
        }
        setQuestionSetsByStudent(qMap);
        setPracticeSessionsByStudent(pMap);
        setMockInterviewsByStudent(mMap);
        setEvaluationsByStudent(eMap);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load Interview Preparation records from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshStudentQuestionSets = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentInterviewQuestionSets(uid, studentId);
      setQuestionSetsByStudent((prev) => ({ ...prev, [studentId]: items }));
    },
    [uid]
  );

  const refreshStudentPracticeSessions = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentInterviewPracticeSessions(uid, studentId);
      setPracticeSessionsByStudent((prev) => ({ ...prev, [studentId]: items }));
    },
    [uid]
  );

  const refreshStudentMockInterviews = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentMockInterviews(uid, studentId);
      setMockInterviewsByStudent((prev) => ({ ...prev, [studentId]: items }));
    },
    [uid]
  );

  const refreshStudentEvaluations = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const items = await listStudentInterviewEvaluations(uid, studentId);
      setEvaluationsByStudent((prev) => ({ ...prev, [studentId]: items }));
    },
    [uid]
  );

  const getQuestionSetsForStudent = useCallback(
    (studentId: string | null) => (studentId ? questionSetsByStudent[studentId] ?? [] : []),
    [questionSetsByStudent]
  );

  const getPracticeSessionsForStudent = useCallback(
    (studentId: string | null) =>
      studentId ? practiceSessionsByStudent[studentId] ?? [] : [],
    [practiceSessionsByStudent]
  );

  const getMockInterviewsForStudent = useCallback(
    (studentId: string | null) => (studentId ? mockInterviewsByStudent[studentId] ?? [] : []),
    [mockInterviewsByStudent]
  );

  const getEvaluationsForStudent = useCallback(
    (studentId: string | null) => (studentId ? evaluationsByStudent[studentId] ?? [] : []),
    [evaluationsByStudent]
  );

  const createQuestionSet = useCallback(
    async (
      studentId: string,
      input: Parameters<typeof buildInterviewQuestionSetPayload>[2]
    ) => {
      if (!uid) throw new Error("Authentication required to save a question set.");
      const id = await createInterviewQuestionSetRecord(uid, studentId, input);
      await refreshStudentQuestionSets(studentId);
      return id;
    },
    [uid, refreshStudentQuestionSets]
  );

  const deleteQuestionSet = useCallback(
    async (studentId: string, questionSetId: string) => {
      if (!uid) throw new Error("Authentication required to delete a question set.");
      await deleteInterviewQuestionSetRecord(studentId, questionSetId);
      await refreshStudentQuestionSets(studentId);
    },
    [uid, refreshStudentQuestionSets]
  );

  const createPracticeSession = useCallback(
    async (
      studentId: string,
      input: Parameters<typeof buildInterviewPracticeSessionPayload>[2]
    ) => {
      if (!uid) throw new Error("Authentication required to save a practice session.");
      const id = await createInterviewPracticeSessionRecord(uid, studentId, input);
      await refreshStudentPracticeSessions(studentId);
      return id;
    },
    [uid, refreshStudentPracticeSessions]
  );

  const updatePracticeSession = useCallback(
    async (
      studentId: string,
      sessionId: string,
      input: {
        attempts: PracticeQuestionAttempt[];
        evaluatedCount: number;
        averageScore: number | null;
        status: "in_progress" | "completed";
        completedAtMs: number | null;
      }
    ) => {
      if (!uid) throw new Error("Authentication required to update a practice session.");
      await updateInterviewPracticeSessionRecord(studentId, sessionId, input);
      await refreshStudentPracticeSessions(studentId);
    },
    [uid, refreshStudentPracticeSessions]
  );

  const deletePracticeSession = useCallback(
    async (studentId: string, sessionId: string) => {
      if (!uid) throw new Error("Authentication required to delete a practice session.");
      await deleteInterviewPracticeSessionRecord(studentId, sessionId);
      await refreshStudentPracticeSessions(studentId);
    },
    [uid, refreshStudentPracticeSessions]
  );

  const createEvaluation = useCallback(
    async (
      studentId: string,
      input: Parameters<typeof buildInterviewEvaluationPayload>[2]
    ) => {
      if (!uid) throw new Error("Authentication required to save an evaluation.");
      const id = await createInterviewEvaluationRecord(uid, studentId, input);
      await refreshStudentEvaluations(studentId);
      return id;
    },
    [uid, refreshStudentEvaluations]
  );

  const deleteEvaluation = useCallback(
    async (studentId: string, evaluationId: string) => {
      if (!uid) throw new Error("Authentication required to delete an evaluation.");
      await deleteInterviewEvaluationRecord(studentId, evaluationId);
      await refreshStudentEvaluations(studentId);
    },
    [uid, refreshStudentEvaluations]
  );

  const createMockInterview = useCallback(
    async (
      studentId: string,
      input: Parameters<typeof buildMockInterviewPayload>[2]
    ) => {
      if (!uid) throw new Error("Authentication required to start a mock interview.");
      const id = await createMockInterviewRecord(uid, studentId, input);
      await refreshStudentMockInterviews(studentId);
      return id;
    },
    [uid, refreshStudentMockInterviews]
  );

  const updateMockInterview = useCallback(
    async (
      studentId: string,
      mockId: string,
      input: {
        turns: MockInterviewTurn[];
        currentQuestionIndex: number;
        status: "in_progress" | "completed" | "exited";
        report: MockInterviewReport | null;
        completedAtMs: number | null;
      }
    ) => {
      if (!uid) throw new Error("Authentication required to update a mock interview.");
      await updateMockInterviewRecord(studentId, mockId, input);
      await refreshStudentMockInterviews(studentId);
    },
    [uid, refreshStudentMockInterviews]
  );

  const deleteMockInterview = useCallback(
    async (studentId: string, mockId: string) => {
      if (!uid) throw new Error("Authentication required to delete a mock interview.");
      await deleteMockInterviewRecord(studentId, mockId);
      await refreshStudentMockInterviews(studentId);
    },
    [uid, refreshStudentMockInterviews]
  );

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<InterviewContextValue>(
    () => ({
      questionSetsByStudent,
      practiceSessionsByStudent,
      mockInterviewsByStudent,
      evaluationsByStudent,
      loading,
      error,
      getQuestionSetsForStudent,
      getPracticeSessionsForStudent,
      getMockInterviewsForStudent,
      getEvaluationsForStudent,
      createQuestionSet,
      deleteQuestionSet,
      createPracticeSession,
      updatePracticeSession,
      deletePracticeSession,
      createEvaluation,
      deleteEvaluation,
      createMockInterview,
      updateMockInterview,
      deleteMockInterview,
      retryLoad,
    }),
    [
      questionSetsByStudent,
      practiceSessionsByStudent,
      mockInterviewsByStudent,
      evaluationsByStudent,
      loading,
      error,
      getQuestionSetsForStudent,
      getPracticeSessionsForStudent,
      getMockInterviewsForStudent,
      getEvaluationsForStudent,
      createQuestionSet,
      deleteQuestionSet,
      createPracticeSession,
      updatePracticeSession,
      deletePracticeSession,
      createEvaluation,
      deleteEvaluation,
      createMockInterview,
      updateMockInterview,
      deleteMockInterview,
      retryLoad,
    ]
  );

  return (
    <InterviewContext.Provider value={value}>{children}</InterviewContext.Provider>
  );
}

export function useInterviewCoach(): InterviewContextValue {
  const ctx = useContext(InterviewContext);
  if (!ctx) {
    throw new Error("useInterviewCoach must be used within an InterviewProvider.");
  }
  return ctx;
}

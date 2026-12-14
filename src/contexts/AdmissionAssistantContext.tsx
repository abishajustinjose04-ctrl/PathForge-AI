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
  buildDefaultChecklistItems,
  computeChecklistStats,
} from "../lib/admissionEngine";
import {
  createAdmissionConversationRecord,
  createAdmissionEligibilityCheckRecord,
  deleteAdmissionConversationRecord,
  deleteAdmissionEligibilityCheckRecord,
  getStudentAdmissionChecklist,
  listStudentAdmissionConversations,
  listStudentAdmissionEligibilityChecks,
  saveStudentAdmissionChecklist,
  updateAdmissionConversationRecord,
} from "../lib/firestoreService";
import type {
  AdmissionConversationTurn,
  AdmissionDocumentChecklistItem,
  AdmissionEligibilityEvaluation,
  AdmissionEligibilityInput,
  StudentAdmissionChecklist,
  StudentAdmissionConversation,
  StudentAdmissionEligibilityCheck,
} from "../types/domain";
import { useAuth } from "./AuthContext";
import { useStudents } from "./StudentsContext";

interface AdmissionAssistantContextValue {
  conversationsByStudent: Record<string, StudentAdmissionConversation[]>;
  eligibilityChecksByStudent: Record<string, StudentAdmissionEligibilityCheck[]>;
  checklistsByStudent: Record<string, StudentAdmissionChecklist | null>;
  loading: boolean;
  error: string | null;
  getConversationsForStudent: (studentId: string | null) => StudentAdmissionConversation[];
  getEligibilityChecksForStudent: (
    studentId: string | null
  ) => StudentAdmissionEligibilityCheck[];
  getChecklistItemsForStudent: (studentId: string | null) => AdmissionDocumentChecklistItem[];
  createConversation: (
    studentId: string,
    title: string,
    messages: AdmissionConversationTurn[]
  ) => Promise<string>;
  updateConversation: (
    studentId: string,
    conversationId: string,
    title: string,
    messages: AdmissionConversationTurn[]
  ) => Promise<void>;
  deleteConversation: (studentId: string, conversationId: string) => Promise<void>;
  saveEligibilityCheck: (
    studentId: string,
    input: AdmissionEligibilityInput,
    evaluation: AdmissionEligibilityEvaluation
  ) => Promise<string>;
  deleteEligibilityCheck: (studentId: string, checkId: string) => Promise<void>;
  toggleChecklistDocument: (studentId: string, itemId: string) => Promise<void>;
  resetChecklistDocuments: (studentId: string) => Promise<void>;
  retryLoad: () => void;
}

const AdmissionAssistantContext = createContext<
  AdmissionAssistantContextValue | undefined
>(undefined);

export function AdmissionAssistantProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const { students, loading: studentsLoading } = useStudents();
  const uid = user?.uid ?? null;

  const [conversationsByStudent, setConversationsByStudent] = useState<
    Record<string, StudentAdmissionConversation[]>
  >({});
  const [eligibilityChecksByStudent, setEligibilityChecksByStudent] = useState<
    Record<string, StudentAdmissionEligibilityCheck[]>
  >({});
  const [checklistsByStudent, setChecklistsByStudent] = useState<
    Record<string, StudentAdmissionChecklist | null>
  >({});
  const [localFallbackChecklists, setLocalFallbackChecklists] = useState<
    Record<string, AdmissionDocumentChecklistItem[]>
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
        setConversationsByStudent({});
        setEligibilityChecksByStudent({});
        setChecklistsByStudent({});
        setLocalFallbackChecklists({});
        setLoading(false);
        setError(null);
      }
      return;
    }

    if (students.length === 0) {
      setConversationsByStudent({});
      setEligibilityChecksByStudent({});
      setChecklistsByStudent({});
      setLocalFallbackChecklists({});
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(
      students.map(async (student) => {
        const [convs, checks, checklist] = await Promise.all([
          listStudentAdmissionConversations(uid, student.id),
          listStudentAdmissionEligibilityChecks(uid, student.id),
          getStudentAdmissionChecklist(uid, student.id),
        ]);
        return { studentId: student.id, convs, checks, checklist };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const convMap: Record<string, StudentAdmissionConversation[]> = {};
        const checkMap: Record<string, StudentAdmissionEligibilityCheck[]> = {};
        const listMap: Record<string, StudentAdmissionChecklist | null> = {};
        for (const r of results) {
          convMap[r.studentId] = r.convs;
          checkMap[r.studentId] = r.checks;
          listMap[r.studentId] = r.checklist;
        }
        setConversationsByStudent(convMap);
        setEligibilityChecksByStudent(checkMap);
        setChecklistsByStudent(listMap);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load Admission Assistant records from Firestore."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, studentsLoading, studentIdsKey, refreshTick, students]);

  const refreshStudentConversations = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const convs = await listStudentAdmissionConversations(uid, studentId);
      setConversationsByStudent((prev) => ({ ...prev, [studentId]: convs }));
    },
    [uid]
  );

  const refreshStudentEligibilityChecks = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const checks = await listStudentAdmissionEligibilityChecks(uid, studentId);
      setEligibilityChecksByStudent((prev) => ({ ...prev, [studentId]: checks }));
    },
    [uid]
  );

  const refreshStudentChecklist = useCallback(
    async (studentId: string) => {
      if (!uid) return;
      const checklist = await getStudentAdmissionChecklist(uid, studentId);
      setChecklistsByStudent((prev) => ({ ...prev, [studentId]: checklist }));
    },
    [uid]
  );

  const getConversationsForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return conversationsByStudent[studentId] ?? [];
    },
    [conversationsByStudent]
  );

  const getEligibilityChecksForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      return eligibilityChecksByStudent[studentId] ?? [];
    },
    [eligibilityChecksByStudent]
  );

  const getChecklistItemsForStudent = useCallback(
    (studentId: string | null) => {
      if (!studentId) return [];
      const saved = checklistsByStudent[studentId];
      if (saved && saved.items.length > 0) return saved.items;
      return localFallbackChecklists[studentId] ?? buildDefaultChecklistItems();
    },
    [checklistsByStudent, localFallbackChecklists]
  );

  const createConversation = useCallback(
    async (
      studentId: string,
      title: string,
      messages: AdmissionConversationTurn[]
    ) => {
      if (!uid) {
        throw new Error("Authentication required to save an admission conversation.");
      }
      const id = await createAdmissionConversationRecord(uid, studentId, {
        title,
        messages,
      });
      await refreshStudentConversations(studentId);
      return id;
    },
    [uid, refreshStudentConversations]
  );

  const updateConversation = useCallback(
    async (
      studentId: string,
      conversationId: string,
      title: string,
      messages: AdmissionConversationTurn[]
    ) => {
      if (!uid) {
        throw new Error("Authentication required to update an admission conversation.");
      }
      await updateAdmissionConversationRecord(studentId, conversationId, {
        title,
        messages,
      });
      await refreshStudentConversations(studentId);
    },
    [uid, refreshStudentConversations]
  );

  const deleteConversation = useCallback(
    async (studentId: string, conversationId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete an admission conversation.");
      }
      await deleteAdmissionConversationRecord(studentId, conversationId);
      await refreshStudentConversations(studentId);
    },
    [uid, refreshStudentConversations]
  );

  const saveEligibilityCheck = useCallback(
    async (
      studentId: string,
      input: AdmissionEligibilityInput,
      evaluation: AdmissionEligibilityEvaluation
    ) => {
      if (!uid) {
        throw new Error("Authentication required to save an eligibility check.");
      }
      const id = await createAdmissionEligibilityCheckRecord(
        uid,
        studentId,
        input,
        evaluation
      );
      await refreshStudentEligibilityChecks(studentId);
      return id;
    },
    [uid, refreshStudentEligibilityChecks]
  );

  const deleteEligibilityCheck = useCallback(
    async (studentId: string, checkId: string) => {
      if (!uid) {
        throw new Error("Authentication required to delete an eligibility check.");
      }
      await deleteAdmissionEligibilityCheckRecord(studentId, checkId);
      await refreshStudentEligibilityChecks(studentId);
    },
    [uid, refreshStudentEligibilityChecks]
  );

  const toggleChecklistDocument = useCallback(
    async (studentId: string, itemId: string) => {
      if (!uid) {
        throw new Error("Authentication required to update checklist progress.");
      }
      const existingDoc = checklistsByStudent[studentId] ?? null;
      const baseItems =
        existingDoc?.items && existingDoc.items.length > 0
          ? existingDoc.items
          : localFallbackChecklists[studentId] ?? buildDefaultChecklistItems();
      const now = Date.now();
      const updatedItems: AdmissionDocumentChecklistItem[] = baseItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              status: item.status === "prepared" ? "pending" : "prepared",
              updatedAtMs: now,
            }
          : item
      );

      setLocalFallbackChecklists((prev) => ({
        ...prev,
        [studentId]: updatedItems,
      }));
      if (existingDoc) {
        const stats = computeChecklistStats(updatedItems);
        setChecklistsByStudent((prev) => ({
          ...prev,
          [studentId]: {
            ...existingDoc,
            items: updatedItems,
            ...stats,
          },
        }));
      }

      await saveStudentAdmissionChecklist(
        uid,
        studentId,
        updatedItems,
        existingDoc?.id ?? null
      );
      await refreshStudentChecklist(studentId);
    },
    [uid, checklistsByStudent, localFallbackChecklists, refreshStudentChecklist]
  );

  const resetChecklistDocuments = useCallback(
    async (studentId: string) => {
      if (!uid) {
        throw new Error("Authentication required to reset checklist progress.");
      }
      const existingDoc = checklistsByStudent[studentId] ?? null;
      const resetItems = buildDefaultChecklistItems();
      setLocalFallbackChecklists((prev) => ({
        ...prev,
        [studentId]: resetItems,
      }));
      await saveStudentAdmissionChecklist(
        uid,
        studentId,
        resetItems,
        existingDoc?.id ?? null
      );
      await refreshStudentChecklist(studentId);
    },
    [uid, checklistsByStudent, refreshStudentChecklist]
  );

  const retryLoad = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const value = useMemo<AdmissionAssistantContextValue>(
    () => ({
      conversationsByStudent,
      eligibilityChecksByStudent,
      checklistsByStudent,
      loading,
      error,
      getConversationsForStudent,
      getEligibilityChecksForStudent,
      getChecklistItemsForStudent,
      createConversation,
      updateConversation,
      deleteConversation,
      saveEligibilityCheck,
      deleteEligibilityCheck,
      toggleChecklistDocument,
      resetChecklistDocuments,
      retryLoad,
    }),
    [
      conversationsByStudent,
      eligibilityChecksByStudent,
      checklistsByStudent,
      loading,
      error,
      getConversationsForStudent,
      getEligibilityChecksForStudent,
      getChecklistItemsForStudent,
      createConversation,
      updateConversation,
      deleteConversation,
      saveEligibilityCheck,
      deleteEligibilityCheck,
      toggleChecklistDocument,
      resetChecklistDocuments,
      retryLoad,
    ]
  );

  return (
    <AdmissionAssistantContext.Provider value={value}>
      {children}
    </AdmissionAssistantContext.Provider>
  );
}

export function useAdmissionAssistant(): AdmissionAssistantContextValue {
  const ctx = useContext(AdmissionAssistantContext);
  if (!ctx) {
    throw new Error(
      "useAdmissionAssistant must be used within an AdmissionAssistantProvider."
    );
  }
  return ctx;
}

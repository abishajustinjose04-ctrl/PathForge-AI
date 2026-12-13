import { collection, limit, onSnapshot, query, where } from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { db, handleFirestoreError } from "../lib/firebase";
import {
  archiveStudentRecord,
  createStudentRecord,
  deleteStudentRecord,
  restoreStudentRecord,
  updateStudentCareerInterests,
  updateStudentLearningPreferences,
  updateStudentRecord,
} from "../lib/firestoreService";
import type {
  CreateStudentInput,
  LearningPreferences,
  StudentProfile,
  UpdateStudentInput,
} from "../types/domain";
import { OperationType } from "../types/firebase";
import { useAuth } from "./AuthContext";

interface StudentsContextValue {
  students: StudentProfile[];
  selectedStudentId: string | null;
  selectedStudent: StudentProfile | null;
  loading: boolean;
  error: string | null;
  setSelectedStudentId: (id: string | null) => void;
  addStudent: (input: CreateStudentInput) => Promise<string>;
  updateStudent: (studentId: string, input: UpdateStudentInput) => Promise<void>;
  updateCareerInterests: (studentId: string, interests: string[]) => Promise<void>;
  updateLearningPreferences: (
    studentId: string,
    preferences: LearningPreferences
  ) => Promise<void>;
  archiveStudent: (studentId: string) => Promise<void>;
  restoreStudent: (studentId: string) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  refreshKey: number;
  retryLoad: () => void;
}

const StudentsContext = createContext<StudentsContextValue | undefined>(undefined);

export function StudentsProvider({ children }: { children: ReactNode }) {
  const { authReady, user } = useAuth();
  const uid = user?.uid ?? null;

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!authReady || !uid) {
      setStudents([]);
      setSelectedStudentId(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const path = "students";
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: StudentProfile[] = snapshot.docs
          .map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<StudentProfile, "id">),
          }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setStudents(items);
        setSelectedStudentId((prev) => {
          if (prev && items.some((s) => s.id === prev)) return prev;
          return items[0]?.id ?? null;
        });
        setLoading(false);
        setError(null);
      },
      (err) => {
        setLoading(false);
        setError(err.message || "Failed to load student records from Firestore.");
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Error is captured in UI state and logged via handleFirestoreError
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [authReady, uid, refreshKey]);

  const addStudent = useCallback(
    async (input: CreateStudentInput) => {
      if (!uid) {
        throw new Error("Authentication required to create a student profile.");
      }
      const newId = await createStudentRecord(uid, input);
      setSelectedStudentId(newId);
      return newId;
    },
    [uid]
  );

  const updateStudent = useCallback(
    async (studentId: string, input: UpdateStudentInput) => {
      if (!uid) {
        throw new Error("Authentication required to update a student profile.");
      }
      await updateStudentRecord(studentId, input);
    },
    [uid]
  );

  const updateCareerInterests = useCallback(
    async (studentId: string, interests: string[]) => {
      if (!uid) {
        throw new Error("Authentication required to update career interests.");
      }
      await updateStudentCareerInterests(studentId, interests);
    },
    [uid]
  );

  const updateLearningPreferences = useCallback(
    async (studentId: string, preferences: LearningPreferences) => {
      if (!uid) {
        throw new Error("Authentication required to save learning preferences.");
      }
      await updateStudentLearningPreferences(studentId, preferences);
    },
    [uid]
  );

  const archiveStudent = useCallback(async (studentId: string) => {
    await archiveStudentRecord(studentId);
  }, []);

  const restoreStudent = useCallback(async (studentId: string) => {
    await restoreStudentRecord(studentId);
  }, []);

  const deleteStudent = useCallback(async (studentId: string) => {
    await deleteStudentRecord(studentId);
  }, []);

  const retryLoad = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? null,
    [students, selectedStudentId]
  );

  const value = useMemo<StudentsContextValue>(
    () => ({
      students,
      selectedStudentId,
      selectedStudent,
      loading,
      error,
      setSelectedStudentId,
      addStudent,
      updateStudent,
      updateCareerInterests,
      updateLearningPreferences,
      archiveStudent,
      restoreStudent,
      deleteStudent,
      refreshKey,
      retryLoad,
    }),
    [
      students,
      selectedStudentId,
      selectedStudent,
      loading,
      error,
      addStudent,
      updateStudent,
      updateCareerInterests,
      updateLearningPreferences,
      archiveStudent,
      restoreStudent,
      deleteStudent,
      refreshKey,
      retryLoad,
    ]
  );

  return <StudentsContext.Provider value={value}>{children}</StudentsContext.Provider>;
}

export function useStudents(): StudentsContextValue {
  const ctx = useContext(StudentsContext);
  if (!ctx) {
    throw new Error("useStudents must be used within a StudentsProvider.");
  }
  return ctx;
}

import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { VALIDATION_LIMITS } from "../config/navigation";
import type {
  CreateStudentInput,
  StudentAssessment,
  StudentAssessmentInput,
  UpdateStudentInput,
  UserProfile,
} from "../types/domain";
import { OperationType } from "../types/firebase";
import { db, handleFirestoreError } from "./firebase";

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
}

function validateAssessmentInput(input: StudentAssessmentInput): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.assessmentDate)) {
    throw new Error("Assessment date must be in YYYY-MM-DD format.");
  }
  if (
    !Number.isFinite(input.attendancePercentage) ||
    input.attendancePercentage < 0 ||
    input.attendancePercentage > 100
  ) {
    throw new Error("Attendance percentage must be between 0 and 100.");
  }
  if (
    !Number.isFinite(input.internalMaxMarks) ||
    input.internalMaxMarks <= 0 ||
    input.internalMaxMarks > 1000
  ) {
    throw new Error("Internal exam maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.internalMarks) ||
    input.internalMarks < 0 ||
    input.internalMarks > input.internalMaxMarks
  ) {
    throw new Error(
      `Internal exam marks must be between 0 and ${input.internalMaxMarks}.`
    );
  }
  if (
    !Number.isFinite(input.assignmentMaxMarks) ||
    input.assignmentMaxMarks <= 0 ||
    input.assignmentMaxMarks > 1000
  ) {
    throw new Error("Assignment maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.assignmentMarks) ||
    input.assignmentMarks < 0 ||
    input.assignmentMarks > input.assignmentMaxMarks
  ) {
    throw new Error(
      `Assignment marks must be between 0 and ${input.assignmentMaxMarks}.`
    );
  }
  if (
    !Number.isFinite(input.studyHoursPerWeek) ||
    input.studyHoursPerWeek < 0 ||
    input.studyHoursPerWeek > 168
  ) {
    throw new Error("Study hours per week must be between 0 and 168.");
  }
  if (
    !Number.isFinite(input.previousExamMaxMarks) ||
    input.previousExamMaxMarks <= 0 ||
    input.previousExamMaxMarks > 1000
  ) {
    throw new Error("Previous exam maximum marks must be between 1 and 1000.");
  }
  if (
    !Number.isFinite(input.previousExamMarks) ||
    input.previousExamMarks < 0 ||
    input.previousExamMarks > input.previousExamMaxMarks
  ) {
    throw new Error(
      `Previous exam marks must be between 0 and ${input.previousExamMaxMarks}.`
    );
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampString(
      user.displayName || user.email?.split("@")[0] || "PathForge User",
      VALIDATION_LIMITS.DISPLAY_NAME_MAX
    );
    const email = clampString(user.email || "", VALIDATION_LIMITS.EMAIL_MAX);
    const photoURL = clampString(user.photoURL || "", 500);

    await setDoc(ref, {
      uid: user.uid,
      displayName,
      email,
      ...(photoURL ? { photoURL } : {}),
      workspaceMode: "counselor",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createStudentRecord(
  ownerId: string,
  input: CreateStudentInput
): Promise<string> {
  const path = "students";
  const fullName = clampString(input.fullName, VALIDATION_LIMITS.STUDENT_NAME_MAX);
  if (!fullName) {
    throw new Error("Student full name is required.");
  }

  const email = clampString(input.email, VALIDATION_LIMITS.EMAIL_MAX);
  const majorOrTrack = clampString(input.majorOrTrack, VALIDATION_LIMITS.MAJOR_MAX);
  const targetGoal = clampString(input.targetGoal, VALIDATION_LIMITS.TARGET_GOAL_MAX);

  try {
    const docRef = await addDoc(collection(db, path), {
      ownerId,
      fullName,
      ...(email ? { email } : {}),
      academicLevel: input.academicLevel,
      ...(majorOrTrack ? { majorOrTrack } : {}),
      ...(targetGoal ? { targetGoal } : {}),
      status: input.status ?? "active",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentRecord(
  studentId: string,
  input: UpdateStudentInput
): Promise<void> {
  if (!studentId) {
    throw new Error("Student ID is required to update a record.");
  }
  const fullName = clampString(input.fullName, VALIDATION_LIMITS.STUDENT_NAME_MAX);
  if (!fullName) {
    throw new Error("Student full name is required.");
  }

  const email = clampString(input.email, VALIDATION_LIMITS.EMAIL_MAX);
  const majorOrTrack = clampString(input.majorOrTrack, VALIDATION_LIMITS.MAJOR_MAX);
  const targetGoal = clampString(input.targetGoal, VALIDATION_LIMITS.TARGET_GOAL_MAX);

  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      fullName,
      email: email ? email : deleteField(),
      academicLevel: input.academicLevel,
      majorOrTrack: majorOrTrack ? majorOrTrack : deleteField(),
      targetGoal: targetGoal ? targetGoal : deleteField(),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      status: "archived",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await updateDoc(doc(db, "students", studentId), {
      status: "active",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listStudentAssessments(
  ownerId: string,
  studentId: string
): Promise<StudentAssessment[]> {
  const path = `students/${studentId}/assessments`;
  try {
    const q = query(
      collection(db, "students", studentId, "assessments"),
      where("ownerId", "==", ownerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<StudentAssessment, "id">),
      }))
      .sort((a, b) => {
        const dateDiff = b.assessmentDate.localeCompare(a.assessmentDate);
        if (dateDiff !== 0) return dateDiff;
        return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssessmentRecord(
  ownerId: string,
  studentId: string,
  input: StudentAssessmentInput
): Promise<string> {
  if (!studentId) {
    throw new Error("A student must be selected to save an assessment.");
  }
  validateAssessmentInput(input);

  const notes = clampString(input.notes, VALIDATION_LIMITS.ASSESSMENT_NOTES_MAX);
  const path = `students/${studentId}/assessments`;

  try {
    const docRef = await addDoc(collection(db, "students", studentId, "assessments"), {
      ownerId,
      studentId,
      assessmentDate: input.assessmentDate,
      attendancePercentage: Number(input.attendancePercentage),
      internalMarks: Number(input.internalMarks),
      internalMaxMarks: Number(input.internalMaxMarks),
      assignmentMarks: Number(input.assignmentMarks),
      assignmentMaxMarks: Number(input.assignmentMaxMarks),
      studyHoursPerWeek: Number(input.studyHoursPerWeek),
      previousExamMarks: Number(input.previousExamMarks),
      previousExamMaxMarks: Number(input.previousExamMaxMarks),
      ...(notes ? { notes } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssessmentRecord(
  studentId: string,
  assessmentId: string,
  input: StudentAssessmentInput
): Promise<void> {
  if (!studentId || !assessmentId) {
    throw new Error("Student ID and assessment ID are required.");
  }
  validateAssessmentInput(input);

  const notes = clampString(input.notes, VALIDATION_LIMITS.ASSESSMENT_NOTES_MAX);
  const path = `students/${studentId}/assessments/${assessmentId}`;

  try {
    await updateDoc(doc(db, "students", studentId, "assessments", assessmentId), {
      assessmentDate: input.assessmentDate,
      attendancePercentage: Number(input.attendancePercentage),
      internalMarks: Number(input.internalMarks),
      internalMaxMarks: Number(input.internalMaxMarks),
      assignmentMarks: Number(input.assignmentMarks),
      assignmentMaxMarks: Number(input.assignmentMaxMarks),
      studyHoursPerWeek: Number(input.studyHoursPerWeek),
      previousExamMarks: Number(input.previousExamMarks),
      previousExamMaxMarks: Number(input.previousExamMaxMarks),
      notes: notes ? notes : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssessmentRecord(
  studentId: string,
  assessmentId: string
): Promise<void> {
  const path = `students/${studentId}/assessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId, "assessments", assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

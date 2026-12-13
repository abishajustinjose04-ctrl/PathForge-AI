import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { VALIDATION_LIMITS } from "../config/navigation";
import type { CreateStudentInput, UserProfile } from "../types/domain";
import { OperationType } from "../types/firebase";
import { db, handleFirestoreError } from "./firebase";

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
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

export async function deleteStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, "students", studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

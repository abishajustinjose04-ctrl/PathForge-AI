import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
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
  auth,
  firebaseConfigError,
  googleProvider,
  isFirebaseConfigured,
} from "../lib/firebase";
import { ensureUserProfile } from "../lib/firestoreService";
import type { UserProfile } from "../types/domain";

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(
    isFirebaseConfigured ? null : firebaseConfigError
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    let isMounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!isMounted) return;
      setUser(nextUser);

      if (nextUser) {
        try {
          const profile = await ensureUserProfile(nextUser);
          if (isMounted) {
            setUserProfile(profile);
            setAuthError(null);
          }
        } catch (error) {
          if (isMounted) {
            setAuthError(
              error instanceof Error
                ? "Signed in, but could not initialize workspace profile in Firestore."
                : "Profile initialization error."
            );
          }
        }
      } else {
        setUserProfile(null);
      }

      if (isMounted) {
        setAuthReady(true);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setAuthError(
        firebaseConfigError ??
          "Firebase is not configured. Please add VITE_FIREBASE_* environment variables."
      );
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user") {
        setAuthError("Sign-in window was closed before completing authentication.");
      } else if (code === "auth/popup-blocked") {
        setAuthError("Sign-in popup was blocked by your browser. Please allow popups for this site.");
      } else {
        setAuthError(error instanceof Error ? error.message : "Failed to sign in with Google.");
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setUserProfile(null);
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setUserProfile(null);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Failed to sign out.");
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      userProfile,
      authReady,
      authBusy,
      authError,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [user, userProfile, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}

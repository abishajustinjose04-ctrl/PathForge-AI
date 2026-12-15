import { initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { doc, getDocFromServer, getFirestore, type Firestore } from "firebase/firestore";
import { type FirestoreErrorInfo, OperationType } from "../types/firebase";

interface FirebaseAppletConfigFile {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

// Optional discovery so fresh GitHub clones (without gitignored firebase-applet-config.json) still compile cleanly
const configModules = import.meta.glob<{ default?: FirebaseAppletConfigFile } & FirebaseAppletConfigFile>(
  "../../firebase-applet-config.json",
  { eager: true }
);

const rawJsonModule = Object.values(configModules)[0];
const fileConfig: FirebaseAppletConfigFile = rawJsonModule?.default ?? rawJsonModule ?? {};

function readEnvOrFile(envVal: unknown, fileVal: unknown): string {
  if (typeof envVal === "string" && envVal.trim().length > 0) {
    return envVal.trim();
  }
  if (typeof fileVal === "string" && fileVal.trim().length > 0) {
    return fileVal.trim();
  }
  return "";
}

export const EXISTING_FIRESTORE_DATABASE_ID = "ai-studio-82a30577-383c-4f8e-a82e-d05157dab24f";

function isPlaceholderValue(val: string): boolean {
  return !val || val.startsWith("your_") || val.includes("your_project_id");
}

function resolveDatabaseId(envVal: unknown, fileVal: unknown): string {
  for (const candidate of [envVal, fileVal]) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed.length > 0 && !isPlaceholderValue(trimmed) && trimmed !== "(default)") {
        return trimmed;
      }
    }
  }
  return EXISTING_FIRESTORE_DATABASE_ID;
}

const resolvedOptions: FirebaseOptions = {
  apiKey: readEnvOrFile(import.meta.env.VITE_FIREBASE_API_KEY, fileConfig.apiKey),
  authDomain: readEnvOrFile(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, fileConfig.authDomain),
  projectId: readEnvOrFile(import.meta.env.VITE_FIREBASE_PROJECT_ID, fileConfig.projectId),
  storageBucket: readEnvOrFile(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET, fileConfig.storageBucket),
  messagingSenderId: readEnvOrFile(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    fileConfig.messagingSenderId
  ),
  appId: readEnvOrFile(import.meta.env.VITE_FIREBASE_APP_ID, fileConfig.appId),
};

const resolvedDatabaseId = resolveDatabaseId(
  import.meta.env.VITE_FIREBASE_DATABASE_ID,
  fileConfig.firestoreDatabaseId
);

const missingKeys: string[] = [];
if (isPlaceholderValue(resolvedOptions.apiKey ?? "")) missingKeys.push("VITE_FIREBASE_API_KEY");
if (isPlaceholderValue(resolvedOptions.authDomain ?? "")) missingKeys.push("VITE_FIREBASE_AUTH_DOMAIN");
if (isPlaceholderValue(resolvedOptions.projectId ?? "")) missingKeys.push("VITE_FIREBASE_PROJECT_ID");
if (isPlaceholderValue(resolvedOptions.appId ?? "")) missingKeys.push("VITE_FIREBASE_APP_ID");

export const isFirebaseConfigured = missingKeys.length === 0;
export const firebaseConfigError = isFirebaseConfigured
  ? null
  : `Firebase configuration is incomplete (${missingKeys.join(
      ", "
    )}). Copy .env.example to .env and configure your Firebase web app values, or restore firebase-applet-config.json.`;

export const FIREBASE_RUNTIME_TARGET = {
  projectId: resolvedOptions.projectId || "unconfigured",
  firestoreDatabaseId: resolvedDatabaseId,
} as const;

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp(resolvedOptions);
  dbInstance = getFirestore(appInstance, resolvedDatabaseId);
  authInstance = getAuth(appInstance);
} else {
  console.error(firebaseConfigError);
}

export const app = appInstance as FirebaseApp;
export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

let connectionTested = false;

export async function testFirestoreConnection(): Promise<{
  reachable: boolean;
  error?: string;
}> {
  if (!isFirebaseConfigured || !dbInstance) {
    return {
      reachable: false,
      error: firebaseConfigError ?? "Firebase is not configured.",
    };
  }
  try {
    await getDocFromServer(doc(dbInstance, "test", "connection"));
    return { reachable: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("the client is offline")) {
      console.error(
        "Firestore connection check failed: client is offline. Verify Firebase configuration."
      );
      return {
        reachable: false,
        error: "Firestore client is offline. Please verify Firebase configuration.",
      };
    }
    // Permission denied on /test/connection still proves server connectivity
    return { reachable: true };
  }
}

if (isFirebaseConfigured && !connectionTested) {
  connectionTested = true;
  void testFirestoreConnection();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: authInstance?.currentUser?.uid,
      email: authInstance?.currentUser?.email,
      emailVerified: authInstance?.currentUser?.emailVerified,
      isAnonymous: authInstance?.currentUser?.isAnonymous,
      tenantId: authInstance?.currentUser?.tenantId,
      providerInfo:
        authInstance?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };

  const serialized = JSON.stringify(errInfo);
  console.error("Firestore Error:", serialized);
  throw new Error(serialized);
}

import crypto from "crypto";
import type express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;
let cachedProjectId: string | null = null;

export function resolveFirebaseProjectId(): string {
  const fromEnv =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    process.env.GCLOUD_PROJECT?.trim() ||
    process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (fromEnv && !fromEnv.startsWith("your_")) {
    return fromEnv;
  }

  if (cachedProjectId) return cachedProjectId;

  const configPath = path.resolve(__dirname, "..", "firebase-applet-config.json");
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf8");
      const parsed = JSON.parse(raw) as { projectId?: unknown };
      if (typeof parsed.projectId === "string" && parsed.projectId.trim()) {
        cachedProjectId = parsed.projectId.trim();
        return cachedProjectId;
      }
    }
  } catch {
    // Ignore malformed config file; handled by caller
  }

  return "";
}

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < certsExpiresAtMs) {
    return cachedCerts;
  }

  const response = await fetch(FIREBASE_CERTS_URL, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    if (Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    throw new Error(`Failed to fetch Firebase signing certificates (${response.status}).`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get("cache-control") ?? "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.max(300, Number(maxAgeMatch[1])) : 3600;

  cachedCerts = certs;
  certsExpiresAtMs = now + maxAgeSeconds * 1000;
  return cachedCerts;
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : padded + "=".repeat(4 - mod);
  return Buffer.from(normalized, "base64");
}

function decodeBase64UrlJson<T>(segment: string): T {
  const raw = decodeBase64UrlToBuffer(segment).toString("utf8");
  return JSON.parse(raw) as T;
}

export async function verifyFirebaseIdToken(token: string): Promise<AuthenticatedUser> {
  const projectId = resolveFirebaseProjectId();
  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID_MISSING");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed authentication token.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    iss?: unknown;
    aud?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email?: unknown;
    email_verified?: unknown;
  };

  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    throw new Error("Invalid authentication token encoding.");
  }

  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Unsupported authentication token algorithm or key ID.");
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Authentication token signing key could not be verified.");
  }

  const signatureValid = crypto
    .createVerify("RSA-SHA256")
    .update(`${headerB64}.${payloadB64}`)
    .verify(certPem, decodeBase64UrlToBuffer(signatureB64));

  if (!signatureValid) {
    throw new Error("Authentication token signature verification failed.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const clockSkewSeconds = 30;

  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds - clockSkewSeconds) {
    throw new Error("Authentication session expired. Please refresh or sign in again.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + clockSkewSeconds) {
    throw new Error("Authentication token issue timestamp is invalid.");
  }
  if (typeof payload.auth_time === "number" && payload.auth_time > nowSeconds + clockSkewSeconds) {
    throw new Error("Authentication token auth_time is invalid.");
  }
  if (payload.aud !== projectId) {
    throw new Error("Authentication token audience does not match this Firebase project.");
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Authentication token issuer is invalid.");
  }
  if (typeof payload.sub !== "string" || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    throw new Error("Authentication token subject (UID) is missing.");
  }
  if (payload.email_verified === false) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }

  return {
    uid: payload.sub.trim(),
    email: typeof payload.email === "string" ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

export async function requireFirebaseAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required. Please sign in with Google before calling AI endpoints.",
    });
  }

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken || idToken.length > 8192) {
    return res.status(401).json({
      error: "Invalid Bearer authentication token.",
    });
  }

  try {
    const authUser = await verifyFirebaseIdToken(idToken);
    req.authUser = authUser;
    return next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    if (msg === "FIREBASE_PROJECT_ID_MISSING") {
      return res.status(503).json({
        error: "Server Firebase project ID is not configured for token verification.",
      });
    }
    if (msg === "EMAIL_NOT_VERIFIED") {
      return res.status(403).json({
        error: "A verified email address is required to access AI endpoints.",
      });
    }
    return res.status(401).json({
      error: msg || "Invalid or expired authentication session.",
    });
  }
}

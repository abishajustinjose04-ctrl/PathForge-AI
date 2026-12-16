import { GoogleGenAI } from "@google/genai";

function parseTimeoutEnvMs(
  envValue: string | undefined,
  fallbackMs: number,
  minMs: number,
  maxMs: number
): number {
  if (!envValue) return fallbackMs;
  const parsed = Number(envValue.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return fallbackMs;
  return Math.min(maxMs, Math.max(minMs, Math.round(parsed)));
}

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const FAST_FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_TIMEOUT_MS = parseTimeoutEnvMs(
  process.env.GEMINI_TIMEOUT_MS,
  45_000,
  10_000,
  180_000
);
export const DEFAULT_RESUME_GEMINI_TIMEOUT_MS = parseTimeoutEnvMs(
  process.env.GEMINI_RESUME_TIMEOUT_MS,
  90_000,
  15_000,
  180_000
);

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = "";

export function resolveGeminiApiKey(): string {
  const primary = process.env.GEMINI_API_KEY?.trim();
  if (primary) return primary;
  const lowercaseFallback = process.env.gemini_api_key?.trim();
  if (lowercaseFallback) return lowercaseFallback;
  return "";
}

export function isGeminiConfigured(): boolean {
  return resolveGeminiApiKey().length > 0;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in server environment.");
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }

  return cachedClient;
}

export class GeminiTimeoutError extends Error {
  constructor(actionLabel: string, timeoutMs: number) {
    super(
      `Gemini AI timed out after ${Math.round(timeoutMs / 1000)}s while ${actionLabel}. Please try again.`
    );
    this.name = "GeminiTimeoutError";
  }
}

export async function withGeminiTimeout<T>(
  taskOrPromise: Promise<T> | ((signal: AbortSignal) => Promise<T>),
  actionLabel = "processing your request",
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const taskPromise =
    typeof taskOrPromise === "function"
      ? taskOrPromise(controller.signal)
      : taskOrPromise;

  try {
    return await Promise.race([
      taskPromise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          const timeoutError = new GeminiTimeoutError(actionLabel, timeoutMs);
          controller.abort(timeoutError);
          reject(timeoutError);
        }, timeoutMs);
      }),
    ]);
  } catch (err) {
    if (timedOut || controller.signal.aborted) {
      if (err instanceof GeminiTimeoutError) {
        throw err;
      }
      if (controller.signal.reason instanceof GeminiTimeoutError) {
        throw controller.signal.reason;
      }
      throw new GeminiTimeoutError(actionLabel, timeoutMs);
    }
    throw err;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function extractNumericStatus(err: unknown): number {
  if (typeof err !== "object" || err === null) return 0;
  const rec = err as { status?: unknown; code?: unknown; statusCode?: unknown };
  const raw = rec.status ?? rec.statusCode ?? rec.code;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export function classifyGeminiError(
  err: unknown,
  actionLabel: string
): { statusCode: number; message: string } {
  if (err instanceof GeminiTimeoutError) {
    return {
      statusCode: 504,
      message: err.message,
    };
  }

  const rawMessage = err instanceof Error ? err.message : "";
  const statusProp = extractNumericStatus(err);

  if (
    statusProp === 504 ||
    /504|DEADLINE_EXCEEDED|ETIMEDOUT|gateway timeout|request timed out/i.test(rawMessage)
  ) {
    return {
      statusCode: 504,
      message: `Gemini AI request timed out upstream while ${actionLabel}. Please try again.`,
    };
  }

  if (
    statusProp === 429 ||
    /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)
  ) {
    return {
      statusCode: 429,
      message: `Gemini API rate limit or quota exceeded while ${actionLabel}. Please wait a moment and try again.`,
    };
  }

  if (
    statusProp === 503 ||
    /503|UNAVAILABLE|overloaded|high demand|service unavailable/i.test(rawMessage)
  ) {
    return {
      statusCode: 503,
      message: `Gemini AI service is temporarily unavailable due to high demand while ${actionLabel}. Please try again shortly.`,
    };
  }

  if (
    statusProp === 401 ||
    statusProp === 403 ||
    /API_KEY_INVALID|invalid api key|permission denied/i.test(rawMessage)
  ) {
    return {
      statusCode: 503,
      message: "Server Gemini API credentials could not be verified. Please contact the administrator.",
    };
  }

  if (statusProp === 400 || /400|INVALID_ARGUMENT/i.test(rawMessage)) {
    const safeDetail = rawMessage
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]")
      .slice(0, 200);
    return {
      statusCode: 400,
      message: `Gemini rejected the request input while ${actionLabel}${safeDetail ? `: ${safeDetail}` : "."}`,
    };
  }

  const safeDetail = rawMessage
    ? rawMessage.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]").slice(0, 200)
    : "Upstream AI request failed.";

  return {
    statusCode: 502,
    message: `Gemini AI error while ${actionLabel}: ${safeDetail}`,
  };
}

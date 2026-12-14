import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
export const DEFAULT_GEMINI_TIMEOUT_MS = 45_000;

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
  promise: Promise<T>,
  actionLabel = "processing your request",
  timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new GeminiTimeoutError(actionLabel, timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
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
  const statusProp =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : 0;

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
    /503|UNAVAILABLE|overloaded|service unavailable/i.test(rawMessage)
  ) {
    return {
      statusCode: 503,
      message: `Gemini AI service is temporarily busy while ${actionLabel}. Please try again shortly.`,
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

  const safeDetail = rawMessage
    ? rawMessage.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]").slice(0, 200)
    : "Upstream AI request failed.";

  return {
    statusCode: 502,
    message: `Gemini AI error while ${actionLabel}: ${safeDetail}`,
  };
}

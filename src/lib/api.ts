import type { ServerHealthStatus } from "../types/domain";

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  const response = await fetch("/api/health", {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Server health check failed (${response.status})`);
  }

  return (await response.json()) as ServerHealthStatus;
}

export async function generateServerAiResponse(params: {
  prompt: string;
  systemInstruction?: string;
}): Promise<{ text: string; model: string }> {
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    model?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `AI request failed (${response.status})`);
  }

  return {
    text: payload.text ?? "",
    model: payload.model ?? "gemini-4-hydrogen",
  };
}

import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { DEFAULT_GEMINI_MODEL, getGeminiClient, isGeminiConfigured } from "./server/gemini.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "1mb" }));

  // Server health and readiness route (never exposes secrets)
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "PathForge AI",
      aiConfigured: isGeminiConfigured(),
      model: DEFAULT_GEMINI_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side Gemini proxy foundation endpoint
  app.post("/api/ai/generate", async (req, res) => {
    try {
      if (!isGeminiConfigured()) {
        return res.status(503).json({
          error: "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.",
        });
      }

      const { prompt, systemInstruction } = req.body ?? {};
      if (typeof prompt !== "string" || prompt.trim().length === 0) {
        return res.status(400).json({ error: "A non-empty prompt string is required." });
      }
      if (prompt.length > 12000) {
        return res.status(400).json({ error: "Prompt exceeds maximum allowed length (12,000 characters)." });
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: DEFAULT_GEMINI_MODEL,
        contents: prompt.trim(),
        config:
          typeof systemInstruction === "string" && systemInstruction.trim().length > 0
            ? { systemInstruction: systemInstruction.trim() }
            : undefined,
      });

      return res.json({
        text: response.text ?? "",
        model: DEFAULT_GEMINI_MODEL,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to generate AI response.";
      console.error("Server Gemini API error:", message);
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Application build not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PathForge AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start PathForge AI server:", err);
  process.exit(1);
});

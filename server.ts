import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import {
  classifyGeminiError,
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  withGeminiTimeout,
} from "./server/gemini.ts";
import { requireFirebaseAuth } from "./server/authMiddleware.ts";
import { createRateLimiter } from "./server/rateLimit.ts";
import {
  analyzeResumeDocument,
  ResumeProcessingError,
} from "./server/resumeAnalyzer.ts";
import {
  CareerExplainerError,
  generateCareerExplanation,
  type CareerExplainRequest,
} from "./server/careerExplainer.ts";
import {
  AdmissionAssistantError,
  generateAdmissionAnswer,
  type AdmissionChatRequest,
} from "./server/admissionAssistant.ts";
import {
  generatePersonalizedRoadmap,
  RoadmapGenerateError,
  type RoadmapGenerateRequest,
} from "./server/roadmapGenerator.ts";
import {
  evaluateInterviewAnswer,
  generateInterviewQuestions,
  generateMockFollowUp,
  generateMockInterviewReport,
  InterviewAssistantError,
  type EvaluateInterviewAnswerRequest,
  type GenerateInterviewQuestionsRequest,
  type GenerateMockFollowUpRequest,
  type GenerateMockReportRequest,
} from "./server/interviewAssistant.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);

  const aiStandardLimiter = createRateLimiter({
    name: "ai-standard",
    windowMs: 60_000,
    maxRequests: 30,
  });

  const aiHeavyLimiter = createRateLimiter({
    name: "ai-heavy",
    windowMs: 60_000,
    maxRequests: 12,
  });

  app.use(express.json({ limit: "8mb" }));

  // Handle oversized JSON payloads gracefully instead of HTML error pages
  app.use(
    (
      err: { type?: string; status?: number },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === "entity.too.large" || err?.status === 413) {
        return res.status(413).json({
          error: "Uploaded file exceeds the maximum allowed size of 5 MB.",
        });
      }
      return next(err);
    }
  );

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
  app.post("/api/ai/generate", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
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
      if (typeof systemInstruction === "string" && systemInstruction.length > 4000) {
        return res.status(400).json({ error: "System instruction exceeds maximum allowed length (4,000 characters)." });
      }

      const ai = getGeminiClient();
      const response = await withGeminiTimeout(
        ai.models.generateContent({
          model: DEFAULT_GEMINI_MODEL,
          contents: prompt.trim(),
          config:
            typeof systemInstruction === "string" && systemInstruction.trim().length > 0
              ? { systemInstruction: systemInstruction.trim() }
              : undefined,
        }),
        "generating your AI response"
      );

      return res.json({
        text: response.text ?? "",
        model: DEFAULT_GEMINI_MODEL,
      });
    } catch (error) {
      const classified = classifyGeminiError(error, "generating your AI response");
      console.error("Server Gemini API error:", classified.message);
      return res.status(classified.statusCode).json({ error: classified.message });
    }
  });

  // Server-side PDF/DOCX extraction and structured Gemini resume analysis
  app.post("/api/resume/analyze", requireFirebaseAuth, aiHeavyLimiter, async (req, res) => {
    try {
      const { fileName, mimeType, fileBase64, targetRole, studentContext } = req.body ?? {};
      if (typeof fileName !== "string" || !fileName.trim()) {
        return res.status(400).json({ error: "A valid fileName is required." });
      }
      if (typeof fileBase64 !== "string" || !fileBase64.trim()) {
        return res.status(400).json({ error: "File contents are required." });
      }

      const result = await analyzeResumeDocument({
        fileName: fileName.trim(),
        mimeType: typeof mimeType === "string" ? mimeType : "",
        fileBase64,
        targetRole: typeof targetRole === "string" ? targetRole : undefined,
        studentContext: typeof studentContext === "string" ? studentContext : undefined,
      });

      return res.json(result);
    } catch (error) {
      if (error instanceof ResumeProcessingError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Resume analyzer server error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to analyze resume. Please try again." });
    }
  });

  // Server-side grounded Gemini explanation for deterministic career matches
  app.post("/api/career/explain", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as CareerExplainRequest;
      const result = await generateCareerExplanation(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof CareerExplainerError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Career explainer server error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to explain career matches. Please try again." });
    }
  });

  // Server-side grounded Gemini admission chat assistant
  app.post("/api/admission/ask", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as AdmissionChatRequest;
      const result = await generateAdmissionAnswer(payload ?? {});
      return res.json(result);
    } catch (error) {
      if (error instanceof AdmissionAssistantError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Admission assistant server error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to answer admission question. Please try again." });
    }
  });

  // Server-side grounded Gemini learning roadmap generation with deterministic fallback
  app.post("/api/roadmap/generate", requireFirebaseAuth, aiHeavyLimiter, async (req, res) => {
    try {
      const payload = req.body as RoadmapGenerateRequest;
      const result = await generatePersonalizedRoadmap(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof RoadmapGenerateError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Roadmap generator server error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to generate learning roadmap. Please try again." });
    }
  });

  // Server-side Module 7: AI Interview Preparation Assistant endpoints
  app.post("/api/interview/generate-questions", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as GenerateInterviewQuestionsRequest;
      const result = await generateInterviewQuestions(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof InterviewAssistantError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Interview question generator error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to generate interview questions. Please try again." });
    }
  });

  app.post("/api/interview/evaluate-answer", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as EvaluateInterviewAnswerRequest;
      const result = await evaluateInterviewAnswer(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof InterviewAssistantError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Interview answer evaluation error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to evaluate interview answer. Please try again." });
    }
  });

  app.post("/api/interview/mock-followup", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as GenerateMockFollowUpRequest;
      const result = await generateMockFollowUp(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof InterviewAssistantError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Interview mock follow-up error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to generate mock follow-up. Please try again." });
    }
  });

  app.post("/api/interview/mock-report", requireFirebaseAuth, aiStandardLimiter, async (req, res) => {
    try {
      const payload = req.body as GenerateMockReportRequest;
      const result = await generateMockInterviewReport(payload);
      return res.json(result);
    } catch (error) {
      if (error instanceof InterviewAssistantError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error("Interview mock report error:", error instanceof Error ? error.message : error);
      return res.status(500).json({ error: "Failed to generate mock interview report. Please try again." });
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

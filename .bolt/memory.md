# Project memory

## Product intent & audience

- **PathForge AI** — full-stack student career guidance / counselor workspace imported from GitHub (existing codebase, not greenfield).
- Audience: counselors managing students; students benefit from AI-driven guidance.
- Stack: React 19 + TypeScript + Vite frontend; Express server (`server.ts`) as secure proxy for Gemini API; Firebase Auth; Cloud Firestore persistence.

## Brand personality & voice

- Professional, supportive counseling tone; "assistant/coach" framing for AI modules (Admission Assistant, Interview Coach).
- Workspace-style product: guidance, readiness, progress.

## Visual design & UX direction

- Dashboard-centric layout with module entry points and readiness overview.
- Charted data visualizations (Performance Analysis uses charts).
- Module workspaces follow a consistent pattern: input/upload → AI analysis → saved results with progress tracking.
- Pattern to preserve: per-module page in `src/pages/`, context provider in `src/contexts/` wired via `src/App.tsx`.

## Decisions, constraints & rationale

- **Preserve existing architecture and all working modules; never rebuild or recreate.** Report problems before changing files.
- 6 of 8 modules complete: Dashboard, Student Management (CRUD, archive/restore), Performance Analysis, Resume Analyzer (PDF/DOCX, server-side extraction), Career Recommendations (deterministic matcher + Gemini explanations), Learning Roadmap (Gemini + deterministic fallback, milestone tracking).
- 2 stubbed modules: **Admission Assistant** and **Interview Coach** (static "coming soon" pages, no logic/storage/Gemini integration).
- Do not change the Firebase project; never expose API keys; never weaken Firestore rules. Gemini is called server-side only — no client-side key exposure found.
- Firestore rules are default-deny with per-collection validation/ownership checks; they already allow `aiSessions` with `module: 'admission' | 'interview'`, so no rule changes needed for new modules.
- New server modules should follow the existing pattern: reusable generic AI endpoint + per-module Gemini services in `server/`.
- Minor known issue: client AI fallback hard-codes a model string in browser code (cosmetic).
- Files to touch to complete one missing module: `server.ts` (new route), new `server/` Gemini service, `src/lib/api.ts`, `src/lib/firestoreService.ts` (reuse `aiSessions`), `src/types/domain.ts`, `src/pages/<Module>Page.tsx`, new context in `src/contexts/` + `src/App.tsx`.

## Open questions & assumptions

- Which module to build first: Admission Assistant or Interview Coach? (awaiting user choice)
- Assumed: no other hidden/unfinished features beyond the two stubs; rules need no changes for new modules.
- Assumed: AI-session persistence via `aiSessions` collection is the desired storage pattern for the new modules.
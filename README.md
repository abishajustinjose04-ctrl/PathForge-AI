# PathForge AI

PathForge AI is a full-stack academic guidance and career readiness platform built with React 19, TypeScript, Vite, Tailwind CSS v4, Express, Firebase Authentication, Cloud Firestore, and the `@google/genai` server SDK. It connects academic performance tracking, resume skill extraction, deterministic career compatibility scoring, personalized learning roadmaps, admission counseling, interview coaching, and skill passport tracking in a single dark-mode workspace.

---

## 1. Project Overview

Students and academic counselors often rely on disconnected spreadsheets, generic AI prompts, and ungrounded match scores. PathForge AI unifies student records, transparent deterministic scoring engines, and grounded server-side Gemini AI assistance so every recommendation and coaching response traces directly to verified student inputs.

---

## 2. Implemented Modules (9 Integrated Workflows)

1. **Dashboard**: Real-time summary of student profiles, active roadmaps, recent resume analyses, assessment risk indicators, server AI readiness, and quick module shortcuts.
2. **Student Management**: Full CRUD lifecycle (create, edit, search, archive/restore, delete) for student profiles tracking academic level, major/track, target career goal, and career interests.
3. **Performance Analysis**: Deterministic Academic Performance Indicator (API) calculation `(Attendance × 30%) + (Internal Marks × 40%) + (Assignment Marks × 30%)`, configurable Low/Moderate/High risk thresholds, longitudinal Recharts trend visualization, and optional Gemini coaching commentary.
4. **Resume Analyzer**: Upload text-based PDF (`.pdf`) and Word (`.docx`) resumes (up to 5 MB). Server-side binary header verification (`unpdf` + `mammoth`) extracts text and uses Gemini structured output to surface technical/soft skills with resume evidence, project bullet improvements, formatting issues, and missing sections (no synthetic ATS percentages).
5. **Career Recommendations**: Deterministic weighted compatibility scoring across 8 curated career profiles using Technical Skills (`60%`), Academic Score (`15%`), Soft Skills (`10%`), and Interest Alignment (`15%`) with proportional weight redistribution when sources are missing, side-by-side comparison, and optional grounded Gemini explanations.
6. **Learning Roadmap**: 5-stage, 10-milestone interactive curriculum generator (Gemini-personalized or deterministic skill-gap engine) linked exclusively to a curated catalog of verified documentation and courses, complete with prerequisite gating, personal study notes, weekly hour estimation, and Recharts stage progress tracking.
7. **Admission Assistant**: Grounded Gemini admission Q&A clearly separating verified context from general guidance, deterministic academic eligibility calculator, and interactive document preparation checklist.
8. **Interview Coach**: Question Practice mode across 15 technical/project/behavioral/HR categories (Gemini-generated or curated fallback bank with optional countdown timer), 6-dimension rubric answer evaluation (Gemini with deterministic fallback), Adaptive Mock Interview simulator with follow-up probes and post-session reports, and longitudinal analytics.
9. **Career Trust & Simulation**:
   - **Skill Passport & Evidence**: Log student skill claims with `Claimed` or `Pending Review` statuses, evidence descriptions, and validated `http(s)` GitHub repository / certificate URLs.
   - **What-If Career Simulator**: Interactive sandbox allowing students to toggle hypothetical skills, adjust simulated academic scores, and inspect live Career Compatibility Score impact using the deterministic matching engine without modifying saved records.

---

## 3. Technology Stack

- **Frontend**: React 19 (`^19.0.1`), TypeScript, Vite 8, React Router v7, Tailwind CSS v4, Lucide React, Motion, Recharts.
- **Backend**: Express (`server.ts`) co-hosting Vite middleware in development and serving static production assets (`dist/`), with Firebase ID-token verification (`server/authMiddleware.ts`) and per-user rate limiting (`server/rateLimit.ts`).
- **Database & Authentication**: Firebase Authentication (Google Sign-In) & Cloud Firestore (supports named database `ai-studio-82a30577-383c-4f8e-a82e-d05157dab24f` or `(default)`).
- **AI Integration**: Server-side `@google/genai` SDK proxying Gemini calls strictly from `server/*` routes.

---

## 4. Architecture & Persistence Model

- **Server-Side AI Proxy**: All `/api/*` Gemini endpoints require a valid Firebase Auth `Bearer <idToken>` from a signed-in user with a verified email, enforce request size limits and per-user rate limits, apply request timeouts, and never expose `GEMINI_API_KEY` to the browser.
- **Firestore Scoped Persistence**: Student profiles, academic assessments, resume analyses, career recommendation snapshots, admission conversations/eligibility checks/checklists, and interview sets/sessions/evaluations/mock interviews are stored under `/students/{studentId}/...` protected by `firestore.rules` (`ownerId == request.auth.uid` and `email_verified == true`).
- **Per-User Browser `localStorage` Modules**: Learning Roadmaps (`pathforge_learning_roadmaps_<uid>`) and Skill Passport claims (`pathforge_skill_passport_<uid>_<studentId>`) are persisted locally in the browser, scoped by authenticated user UID and student ID.

---

## 5. Prerequisites

- **Node.js**: v18+ (v20+ recommended)
- **npm**: v9+
- **Firebase Project** with:
  - **Authentication -> Sign-in method -> Google** enabled
  - **Authorized domains** configured (e.g., `localhost` for local dev, plus your deployed domain)
  - **Cloud Firestore** database created (named database ID `ai-studio-82a30577-383c-4f8e-a82e-d05157dab24f` or your configured database ID) with `firestore.rules` deployed
- **Gemini API Key**: Server-side `GEMINI_API_KEY` from Google AI Studio

---

## 6. Fresh-Clone Installation & Setup

1. **Clone the repository and install dependencies**:
   ```bash
   git clone https://github.com/abishajustinjose04-ctrl/PathForge-AI.git
   cd PathForge-AI
   npm install
   ```

2. **Create `.env` from `.env.example`**:
   ```bash
   cp .env.example .env
   ```
   Fill in every required variable in `.env`:
   - `GEMINI_API_KEY`: Your server-side Gemini API key (never prefixed with `VITE_`).
   - `PORT`: `3000` (default).
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`: Public Firebase Web App config from Firebase Console -> Project Settings.
   - `VITE_FIREBASE_DATABASE_ID`: Your Firestore database ID (e.g., `ai-studio-82a30577-383c-4f8e-a82e-d05157dab24f` or `(default)`).

3. **Deploy Firestore Security Rules** (if using your own Firebase project):
   ```bash
   firebase deploy --only firestore:rules
   ```

4. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser and sign in with Google.

---

## 7. Available Scripts & Verification

- `npm run dev`: Starts Express + Vite middleware server on port `3000`.
- `npm run lint`: Runs TypeScript type checking (`tsc --noEmit`).
- `npm run build`: Builds the production frontend bundle (`vite build`).
- `npx eslint firestore.rules`: Validates Firestore security rules using `@firebase/eslint-plugin-security-rules`.

---

## 8. Known Limitations

- **Scanned / Image PDFs**: Resume Analyzer requires text-based `.pdf` or `.docx` files; optical character recognition (OCR) for scanned image PDFs is not enabled.
- **Browser-Local Modules**: Learning Roadmaps and Skill Passport claims are stored in browser `localStorage` scoped per authenticated UID rather than synced across devices via Firestore.
- **Deterministic Fallbacks**: Learning Roadmap generation and Interview Answer Evaluation fall back to deterministic engines when Gemini is unavailable or rate-limited, and display clear mode indicators when fallback is active.
- **Skill Claims Status**: Career Trust Skill Passport tracks self-logged claims (`Claimed` / `Pending Review`) with optional external GitHub/certificate URLs; it does not execute automated code grading or proctored exams.

---

## 9. Security Summary

- **No Client-Side Secrets**: `GEMINI_API_KEY` is read exclusively in `server/` and never bundled into `dist/`.
- **Authenticated AI Endpoints**: All `/api/*` AI routes (except `/api/health`) require a verified Firebase ID token and enforce rate limiting.
- **Gitignored Local Configs**: `.env`, `*service-account*.json`, and `*firebase*.json` are excluded via `.gitignore`.

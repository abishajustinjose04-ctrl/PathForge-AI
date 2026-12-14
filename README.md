# PathForge AI

PathForge AI is an advanced, enterprise-grade AI-powered student career development and academic guidance platform built with React, Vite, TypeScript, Tailwind CSS, and Google Gemini. It bridges academic learning, performance analytics, resume intelligence, career path matching, personalized learning roadmaps, admission counseling, interview preparation, and skill passport verification.

---

## 1. Short Project Description
PathForge AI provides students and academic counselors with an intelligent, end-to-end guidance suite. It leverages Google Gemini AI models to analyze student resumes, calculate multi-semester academic performance, generate personalized learning roadmaps with official resources, counsel college admissions, conduct mock interviews with real-time feedback, and track student skill claims alongside What-If career simulations.

## 2. Problem Statement & Solution
- **Problem**: Students often struggle to connect academic coursework, resume skills, and career goals into actionable learning plans. Admission requirements, technical interview readiness, and skill verification lack transparent, structured tooling.
- **Solution**: PathForge AI integrates automated resume parsing, academic performance tracking, Gemini-powered learning roadmap generation, admission task management, structured interview coaching, and the Career Trust & Simulation engine into a single unified platform.

## 3. Key Features & Modules
1. **Executive Dashboard**: Real-time overview of student profiles, active roadmaps, recent resume analyses, and quick action shortcuts.
2. **Student Profiles**: Comprehensive academic profiles tracking student majors, GPA/academic levels, career interests, and milestones.
3. **Performance Analysis**: Multi-semester GPA calculations, attendance tracking, study hour recommendations, and academic strength diagnostics.
4. **Resume Analyzer**: Automated parsing of resumes with skill extraction, strength/weakness analysis, formatting checks, and ATS optimization suggestions.
5. **Career Recommendations**: Career compatibility scoring matching student skills and academic performance against industry career profiles.
6. **Learning Roadmap**: 5-stage, 10-milestone interactive learning roadmaps generated via Gemini or deterministic fallback with localStorage persistence and milestone progress tracking.
7. **Admission Assistant**: College admission counseling, eligibility checking, requirement exploration, and document preparation checklists.
8. **Interview Coach**: Technical and behavioral interview preparation with AI mock sessions, answer evaluation, and performance analytics.
9. **Career Trust & Simulation**: Skill proof verification engine supporting JavaScript, Python, Java, SQL, and CSS assessment quizzes, GitHub repository / certificate submission, verification statuses, and What-If career compatibility simulations.

## 4. Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS (v4), Lucide React icons, Motion (Framer Motion), Recharts.
- **Backend / Routing**: Express.js server (`server.ts`) co-hosted with Vite middleware.
- **Database & Auth**: Firebase Firestore (named database `ai-studio-82a30577-383c-4f8e-a82e-d05157dab24f`) & Firebase Google Authentication.
- **AI Integration**: `@google/genai` TypeScript SDK utilizing Gemini models for roadmap generation, resume analysis, interview coaching, and admission counseling.

## 5. System Architecture Overview
PathForge AI runs as a modern single-page application (SPA) backed by an Express server (`server.ts`) that handles secure API routing (e.g., proxying requests to Google Gemini via server-side environment secrets) and serves the Vite application. Client-side state is managed via React Context providers connected to Firestore and browser local storage.

## 6. Project Folder Structure
```text
/
├── server.ts                 # Express backend server with Vite middleware & API endpoints
├── src/
│   ├── App.tsx               # Main application shell and route definitions
│   ├── main.tsx              # Application entry point
│   ├── components/           # Reusable modular UI components (layout, roadmap, resume, interview, etc.)
│   ├── contexts/             # React Context providers (Auth, Students, ResumeAnalyses, LearningRoadmaps, etc.)
│   ├── data/                 # Static reference data (career profiles, verified learning resources)
│   ├── lib/                  # Core logic, Firebase integration, Gemini client, career matcher, performance calculator
│   ├── pages/                # Page components for each module (Dashboard, Students, ResumeAnalyzer, LearningRoadmapPage, etc.)
│   └── types/                # TypeScript domain type definitions
├── public/                   # Static assets
├── package.json              # Project dependencies and npm scripts
├── tsconfig.json             # TypeScript configuration
└── .env.example              # Environment variable template
```

## 7. Prerequisites
- Node.js (v18 or higher recommended)
- npm or yarn package manager
- A Firebase project with Firestore and Google Authentication enabled
- A Google Gemini API key (`GEMINI_API_KEY`)

## 8. Installation Instructions
1. Clone the repository:
   ```bash
   git clone https://github.com/abishajustinjose04-ctrl/PathForge-AI.git
   cd PathForge-AI
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

## 9. Environment Variable Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Configure your environment variables in `.env`:
   - `GEMINI_API_KEY`: Your server-side Google Gemini API key.
   - `VITE_FIREBASE_*`: Your public Firebase project configuration credentials.

## 10. Local Development Instructions
Start the development server:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

## 11. Available Scripts & Commands
- `npm run dev`: Starts the development server (`server.ts`).
- `npm run build`: Compiles and bundles the application for production (`vite build`).
- `npm run lint`: Runs TypeScript type checking (`tsc --noEmit`).

## 12. Testing Instructions
- Run type checking:
  ```bash
  npm run lint
  ```
- Run production build check:
  ```bash
  npm run build
  ```

## 13. Security Considerations
- **API Key Safety**: Gemini API keys are kept strictly server-side (`process.env.GEMINI_API_KEY`) and never exposed to the browser client.
- **Authentication**: Firebase Google Authentication is enforced across protected user data.
- **Data Privacy**: No sensitive student records or personal uploads are committed to version control.

## 14. Current Limitations
- Roadmap progress and skill proof records are stored per user session / local device storage where Firestore subcollection rules require named database matching.
- Proctored skill assessments use curated question banks when offline.

## 15. Future Enhancements
- Expanded enterprise multi-institution administrative dashboards.
- Advanced real-time peer study group collaboration channels.
- Expanded LLM-driven coding sandbox evaluation.

## 16. Screenshots Section
*(Place application screenshots in `/docs/screenshots/` and reference here)*
- **Dashboard Overview**: ![Dashboard Placeholder](https://via.placeholder.com/800x450.png?text=PathForge+AI+Dashboard)
- **Learning Roadmap**: ![Roadmap Placeholder](https://via.placeholder.com/800x450.png?text=PathForge+AI+Learning+Roadmap)
- **Career Trust & Simulation**: ![Career Trust Placeholder](https://via.placeholder.com/800x450.png?text=PathForge+AI+Career+Trust)

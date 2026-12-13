import {
  CURATED_INTERVIEW_QUESTIONS,
  INTERVIEW_CATEGORIES,
} from "../data/interviewQuestions";
import { CAREER_PROFILES } from "../data/careerProfiles";
import { findVerifiedResourcesForSkills } from "../data/learningResources";
import type {
  InterviewAnswerEvaluationPayload,
  InterviewCategory,
  InterviewDifficulty,
  InterviewQuestionItem,
  MockInterviewReport,
  MockInterviewTurn,
  MockInterviewType,
  ResumeProjectItem,
  StudentCareerRecommendation,
  StudentInterviewEvaluation,
  StudentInterviewPracticeSession,
  StudentLearningRoadmap,
  StudentMockInterview,
  StudentProfile,
  StudentResumeAnalysis,
  VerifiedLearningResource,
} from "../types/domain";

export const INTERVIEW_EDUCATIONAL_DISCLAIMER =
  "Educational coaching feedback only. Scores measure practice rubric completeness and do not constitute an official hiring assessment or predict interview selection probability.";

export function buildProjectGroundedQuestions(params: {
  projects: ResumeProjectItem[];
  customProjectDescription?: string;
  difficulty: InterviewDifficulty;
  count: number;
}): { questions: InterviewQuestionItem[]; needsProjectInput: boolean } {
  const { projects, customProjectDescription, difficulty, count } = params;
  const cleanCustom = (customProjectDescription ?? "").trim();

  if (projects.length === 0 && !cleanCustom) {
    return { questions: [], needsProjectInput: true };
  }

  const out: InterviewQuestionItem[] = [];

  if (projects.length > 0) {
    projects.slice(0, 3).forEach((proj, pIdx) => {
      const name = proj.name.trim() || `Project ${pIdx + 1}`;
      const techList = proj.technologies.slice(0, 4).join(", ");
      const templates: Array<{ topic: string; text: string }> = [
        {
          topic: "Architecture & Data Flow",
          text: `Walk through the end-to-end architecture of "${name}"${
            techList ? ` (using ${techList})` : ""
          }. How do components communicate and how is state or data persisted?`,
        },
        {
          topic: "Technical Challenge & Debugging",
          text: `What was the hardest technical or debugging challenge you encountered while building "${name}", and how did you diagnose and resolve it?`,
        },
        {
          topic: "Stack Selection & Tradeoffs",
          text: `Why did you choose ${
            techList || "your current technology stack"
          } for "${name}" instead of alternative tools, and what tradeoffs did that create?`,
        },
        {
          topic: "Validation & Error Handling",
          text: `In "${name}", how did you handle input validation, edge cases, and failure recovery so invalid data or service errors don't break the user experience?`,
        },
        {
          topic: "Next-Version Improvements",
          text: `If you were designing version 2 of "${name}" for higher scale or production reliability, what specific improvements would you prioritize first?`,
        },
      ];

      templates.forEach((tpl, tIdx) => {
        if (out.length >= count) return;
        out.push({
          id: `proj-${pIdx + 1}-${tIdx + 1}-${Date.now()}`,
          question: tpl.text,
          category: "Project-Based Questions",
          difficulty,
          source: "resume_project",
          focusTopic: tpl.topic,
          groundingNote: `Grounded directly in resume project "${name}".`,
          projectReference: name,
        });
      });
    });
  } else if (cleanCustom) {
    const snippet =
      cleanCustom.length > 100 ? `${cleanCustom.slice(0, 97)}...` : cleanCustom;
    const templates: Array<{ topic: string; text: string }> = [
      {
        topic: "Project Architecture",
        text: `Based on the project you described ("${snippet}"), explain its overall architecture and how data moves between the interface, logic layer, and storage.`,
      },
      {
        topic: "Technical Challenges",
        text: `In the project you described ("${snippet}"), what was the trickiest technical bug or constraint you solved, and how did you verify the fix?`,
      },
      {
        topic: "Stack Rationale",
        text: `Why did you pick the libraries, languages, or database used in your project ("${snippet}"), and what alternative did you consider?`,
      },
      {
        topic: "Validation & Error Handling",
        text: `How does your project ("${snippet}") validate user inputs and handle unexpected API or database errors gracefully?`,
      },
      {
        topic: "Future Iteration",
        text: `What would you refactor or improve first in your project ("${snippet}") if another engineer took over or traffic increased 10x?`,
      },
    ];

    templates.forEach((tpl, idx) => {
      if (out.length >= count) return;
      out.push({
        id: `proj-custom-${idx + 1}-${Date.now()}`,
        question: tpl.text,
        category: "Project-Based Questions",
        difficulty,
        source: "resume_project",
        focusTopic: tpl.topic,
        groundingNote: "Grounded in student-provided project description.",
        projectReference: "Student-provided project description",
      });
    });
  }

  return { questions: out.slice(0, count), needsProjectInput: false };
}

export function selectCuratedQuestions(params: {
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  targetRole: string;
  projects?: ResumeProjectItem[];
  customProjectDescription?: string;
  count?: number;
}): { questions: InterviewQuestionItem[]; needsProjectInput: boolean } {
  const count = Math.min(10, Math.max(1, params.count ?? 4));

  if (params.category === "Project-Based Questions") {
    const projResult = buildProjectGroundedQuestions({
      projects: params.projects ?? [],
      customProjectDescription: params.customProjectDescription,
      difficulty: params.difficulty,
      count,
    });
    if (projResult.needsProjectInput) {
      return projResult;
    }
    if (projResult.questions.length > 0) {
      return { questions: projResult.questions, needsProjectInput: false };
    }
  }

  const exactMatches = CURATED_INTERVIEW_QUESTIONS.filter(
    (q) => q.category === params.category && q.difficulty === params.difficulty
  );
  const categoryMatches = CURATED_INTERVIEW_QUESTIONS.filter(
    (q) => q.category === params.category && q.difficulty !== params.difficulty
  );
  const roleMatches = CURATED_INTERVIEW_QUESTIONS.filter(
    (q) =>
      q.category !== params.category &&
      q.difficulty === params.difficulty &&
      isCategoryRelevantToRole(q.category, params.targetRole)
  );

  const ordered = [...exactMatches, ...categoryMatches, ...roleMatches];
  const unique: InterviewQuestionItem[] = [];
  const seen = new Set<string>();

  for (const item of ordered) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push({
      id: item.id,
      question: item.question,
      category: item.category,
      difficulty: item.difficulty,
      source: "curated_fallback",
      focusTopic: item.focusTopic,
      groundingNote: `Curated ${item.category} (${item.difficulty}) question bank.`,
    });
    if (unique.length >= count) break;
  }

  return { questions: unique, needsProjectInput: false };
}

export function buildCuratedMockQuestionSet(params: {
  interviewType: MockInterviewType;
  difficulty: InterviewDifficulty;
  targetRole: string;
  projects?: ResumeProjectItem[];
  customProjectDescription?: string;
  count: number;
}): InterviewQuestionItem[] {
  const count = Math.min(8, Math.max(2, params.count));
  const pool: InterviewQuestionItem[] = [];
  const seen = new Set<string>();

  const pushCandidate = (q: InterviewQuestionItem) => {
    if (seen.has(q.question)) return;
    seen.add(q.question);
    pool.push(q);
  };

  if (
    (params.interviewType === "Technical" || params.interviewType === "Mixed") &&
    ((params.projects && params.projects.length > 0) ||
      Boolean(params.customProjectDescription?.trim()))
  ) {
    const projRes = buildProjectGroundedQuestions({
      projects: params.projects ?? [],
      customProjectDescription: params.customProjectDescription,
      difficulty: params.difficulty,
      count: 2,
    });
    projRes.questions.forEach(pushCandidate);
  }

  const allowedCategories: InterviewCategory[] =
    params.interviewType === "HR"
      ? ["HR Questions", "Behavioral Questions"]
      : params.interviewType === "Behavioral"
        ? ["Behavioral Questions", "HR Questions"]
        : params.interviewType === "Technical"
          ? INTERVIEW_CATEGORIES.filter(
              (c) =>
                c !== "HR Questions" &&
                c !== "Behavioral Questions" &&
                c !== "Project-Based Questions"
            )
          : INTERVIEW_CATEGORIES.filter((c) => c !== "Project-Based Questions");

  const ranked = CURATED_INTERVIEW_QUESTIONS.filter((item) =>
    allowedCategories.includes(item.category)
  ).sort((a, b) => {
    const aDiff = a.difficulty === params.difficulty ? 2 : 0;
    const bDiff = b.difficulty === params.difficulty ? 2 : 0;
    const aRole = isCategoryRelevantToRole(a.category, params.targetRole) ? 1 : 0;
    const bRole = isCategoryRelevantToRole(b.category, params.targetRole) ? 1 : 0;
    return bDiff + bRole - (aDiff + aRole);
  });

  for (const item of ranked) {
    if (pool.length >= count) break;
    pushCandidate({
      id: `mock-${item.id}`,
      question: item.question,
      category: item.category,
      difficulty: item.difficulty,
      source: "curated_fallback",
      focusTopic: item.focusTopic,
      groundingNote: `Curated ${params.interviewType} mock prompt (${item.category}).`,
    });
  }

  return pool.slice(0, count);
}

function isCategoryRelevantToRole(
  category: InterviewCategory,
  targetRole: string
): boolean {
  const role = targetRole.toLowerCase();
  if (!role) return true;
  if (role.includes("frontend") || role.includes("react")) {
    return ["React", "Web Development", "Programming Fundamentals", "Behavioral Questions"].includes(
      category
    );
  }
  if (role.includes("java")) {
    return ["Java", "Object-Oriented Programming", "Database Management Systems", "Backend Development"].includes(
      category
    );
  }
  if (role.includes("python")) {
    return ["Python", "Backend Development", "Database Management Systems", "Data Structures & Algorithms"].includes(
      category
    );
  }
  if (role.includes("machine learning") || role.includes("ai") || role.includes("data")) {
    return ["AI & Machine Learning", "Python", "Database Management Systems", "Data Structures & Algorithms"].includes(
      category
    );
  }
  if (role.includes("backend")) {
    return ["Backend Development", "Database Management Systems", "Computer Networks", "Operating Systems"].includes(
      category
    );
  }
  return true;
}

export function buildDeterministicRubricEvaluation(params: {
  questionText: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  studentAnswer: string;
  fallbackReason?: string;
}): InterviewAnswerEvaluationPayload {
  const answer = params.studentAnswer.trim();
  const words = answer ? answer.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const lower = answer.toLowerCase();

  // Match expected concepts from curated bank if available, else category keywords
  const curatedMatch = CURATED_INTERVIEW_QUESTIONS.find(
    (q) => q.question.toLowerCase() === params.questionText.trim().toLowerCase()
  );
  const conceptKeywords = curatedMatch?.expectedConcepts ?? getDefaultKeywordsForCategory(params.category);

  const matchedConcepts = conceptKeywords.filter((kw) =>
    lower.includes(kw.toLowerCase())
  );
  const missingKeywords = conceptKeywords.filter(
    (kw) => !lower.includes(kw.toLowerCase())
  );

  const hasConcreteExample =
    /\b(for example|for instance|in my project|when i|such as|specifically|resulted in|trade-?off|because)\b/i.test(
      answer
    );
  const hasStructure =
    wordCount >= 35 && /[.!?].*[.!?]/.test(answer);

  const conceptCoverageRatio =
    conceptKeywords.length > 0 ? matchedConcepts.length / conceptKeywords.length : 0.4;

  const lengthScore =
    wordCount < 10 ? 20 : wordCount < 25 ? 45 : wordCount < 55 ? 70 : wordCount < 120 ? 84 : 88;
  const technicalCorrectness = Math.min(
    95,
    Math.round(35 + conceptCoverageRatio * 55)
  );
  const conceptualUnderstanding = Math.min(
    95,
    Math.round(30 + conceptCoverageRatio * 50 + (hasStructure ? 12 : 0))
  );
  const clarity = Math.min(95, Math.round(lengthScore * 0.65 + (hasStructure ? 28 : 10)));
  const completeness = Math.min(
    95,
    Math.round(lengthScore * 0.5 + conceptCoverageRatio * 45)
  );
  const practicalApplication = Math.min(
    95,
    Math.round((hasConcreteExample ? 72 : 42) + conceptCoverageRatio * 20)
  );
  const communicationQuality = Math.min(
    95,
    Math.round(lengthScore * 0.6 + (hasConcreteExample ? 22 : 8) + (hasStructure ? 12 : 0))
  );

  const overallScore = Math.round(
    (technicalCorrectness +
      conceptualUnderstanding +
      clarity +
      completeness +
      practicalApplication +
      communicationQuality) /
      6
  );

  const strengths: string[] = [];
  if (matchedConcepts.length > 0) {
    strengths.push(
      `Addressed relevant core concepts: ${matchedConcepts.slice(0, 4).join(", ")}.`
    );
  }
  if (hasConcreteExample) {
    strengths.push("Included practical framing or concrete reasoning examples.");
  }
  if (hasStructure) {
    strengths.push("Structured the response across clear multi-sentence explanations.");
  }
  if (strengths.length === 0) {
    strengths.push("Submitted an initial response addressing the prompt directly.");
  }

  const missingConcepts =
    missingKeywords.length > 0
      ? missingKeywords.slice(0, 4).map((kw) => `Consider discussing "${kw}" explicitly.`)
      : ["Include edge cases, complexity/performance bounds, or concrete metrics."];

  const improvements: string[] = [];
  if (wordCount < 40) {
    improvements.push(
      "Expand your explanation to ~60–120 words covering both definition and practical rationale."
    );
  }
  if (!hasConcreteExample) {
    improvements.push(
      params.category === "Behavioral Questions" || params.category === "HR Questions"
        ? "Use the STAR structure (Situation, Task, Action, measurable Result) with a real example."
        : "Anchor your explanation with a concrete code, architecture, or debugging example."
    );
  }
  if (missingKeywords.length > 0) {
    improvements.push(
      `Strengthen technical completeness by explaining ${missingKeywords.slice(0, 3).join(", ")}.`
    );
  }

  return {
    evaluationMode: "deterministic_rubric",
    modelUsed: "deterministic-rubric-fallback",
    overallScore,
    dimensionScores: {
      technicalCorrectness,
      conceptualUnderstanding,
      clarity,
      completeness,
      practicalApplication,
      communicationQuality,
    },
    strengths,
    missingConcepts,
    improvements,
    suggestedStrongerAnswer:
      params.category === "Behavioral Questions" || params.category === "HR Questions"
        ? "A strong response clearly sets the Situation and your specific Task, details 2–3 concrete Actions you personally drove, and closes with a measurable Result and takeaway."
        : `A stronger ${params.category} answer defines the core mechanism precisely, contrasts tradeoffs or failure modes (${conceptKeywords
            .slice(0, 4)
            .join(", ")}), and closes with one real scenario where you applied it.`,
    followUpQuestion: `Building on your answer, what edge case or tradeoff would change your approach in a production setting for ${params.category}?`,
    educationalNotice: `${INTERVIEW_EDUCATIONAL_DISCLAIMER} (Evaluated with deterministic rubric fallback because Gemini AI was unavailable.)`,
    fallbackReason: params.fallbackReason,
  };
}

function getDefaultKeywordsForCategory(category: InterviewCategory): string[] {
  switch (category) {
    case "Data Structures & Algorithms":
      return ["time complexity", "space complexity", "edge case", "tradeoff"];
    case "Database Management Systems":
      return ["index", "join", "normalization", "transaction", "integrity"];
    case "Operating Systems":
      return ["memory", "thread", "process", "scheduling", "lock"];
    case "Computer Networks":
      return ["latency", "tcp", "http", "dns", "security"];
    case "React":
      return ["state", "props", "render", "hook", "effect"];
    case "Java":
      return ["jvm", "interface", "collection", "exception", "thread"];
    case "Python":
      return ["mutable", "generator", "async", "typing", "complexity"];
    case "Backend Development":
      return ["validation", "authentication", "status code", "error", "database"];
    case "AI & Machine Learning":
      return ["validation", "overfitting", "metric", "evaluation", "grounding"];
    case "Behavioral Questions":
    case "HR Questions":
      return ["situation", "action", "result", "learned", "team"];
    default:
      return ["architecture", "validation", "tradeoff", "example"];
  }
}

export function buildDeterministicMockFollowUp(params: {
  previousQuestion: string;
  previousAnswer: string;
  category: InterviewCategory;
}): string {
  const words = params.previousAnswer.trim().split(/\s+/).filter(Boolean).length;
  if (words < 20) {
    return `Could you walk through a concrete example or explain the reasoning behind your last answer in more detail?`;
  }
  if (params.category === "Behavioral Questions" || params.category === "HR Questions") {
    return "What measurable outcome did that action produce, and what would you approach differently if faced with the same situation again?";
  }
  return `Thank you. Following up on that ${params.category} topic: what edge case, bottleneck, or failure scenario would you test first?`;
}

export function buildDeterministicMockReport(params: {
  targetRole: string;
  interviewType: MockInterviewType;
  turns: MockInterviewTurn[];
  fallbackReason?: string;
}): MockInterviewReport {
  const answeredTurns = params.turns.filter((t) => t.studentAnswer.trim().length > 0);
  if (answeredTurns.length === 0) {
    return {
      overallScore: null,
      summary: "No answers were submitted during this mock interview session.",
      strengths: [],
      areasForImprovement: ["Complete at least one response to receive rubric feedback."],
      conceptsToRevise: [],
      communicationFeedback: [],
      recommendedNextCategory: "Programming Fundamentals",
      evaluationMode: "pending_evaluation",
      modelUsed: "deterministic-rubric-fallback",
      educationalNotice: INTERVIEW_EDUCATIONAL_DISCLAIMER,
      fallbackReason: params.fallbackReason,
    };
  }

  const evals = answeredTurns.map((t) =>
    buildDeterministicRubricEvaluation({
      questionText: t.questionText,
      category: t.category,
      difficulty: t.difficulty,
      studentAnswer: t.studentAnswer,
      fallbackReason: params.fallbackReason,
    })
  );

  const avgScore = Math.round(
    evals.reduce((sum, e) => sum + (e.overallScore ?? 0), 0) / evals.length
  );

  const lowestCategory =
    answeredTurns[
      evals.reduce(
        (minIdx, e, i, arr) =>
          (e.overallScore ?? 100) < (arr[minIdx]?.overallScore ?? 100) ? i : minIdx,
        0
      )
    ]?.category ?? "Programming Fundamentals";

  return {
    overallScore: avgScore,
    summary: `Completed ${answeredTurns.length} mock interview responses for ${
      params.targetRole || "your target role"
    } (${params.interviewType}) using deterministic rubric feedback because Gemini AI was unavailable.`,
    strengths: Array.from(new Set(evals.flatMap((e) => e.strengths))).slice(0, 4),
    areasForImprovement: Array.from(
      new Set(evals.flatMap((e) => e.improvements))
    ).slice(0, 4),
    conceptsToRevise: Array.from(
      new Set(evals.flatMap((e) => e.missingConcepts))
    ).slice(0, 4),
    communicationFeedback: [
      "Aim for structured responses with a brief thesis, technical/STAR body, and clear outcome.",
    ],
    recommendedNextCategory: lowestCategory,
    evaluationMode: "deterministic_rubric",
    modelUsed: "deterministic-rubric-fallback",
    educationalNotice: `${INTERVIEW_EDUCATIONAL_DISCLAIMER} (Deterministic rubric fallback report.)`,
    fallbackReason: params.fallbackReason,
  };
}

export interface InterviewAnalyticsSummary {
  totalPracticeQuestions: number;
  completedPracticeSessions: number;
  completedMockInterviews: number;
  totalScoredEvaluations: number;
  averageEvaluationScore: number | null;
  interviewPrepLevel: string;
  skillAreasNeedingImprovement: Array<{
    area: string;
    averageScore: number | null;
    mentionCount: number;
  }>;
  categoryPerformance: Array<{
    category: string;
    averageScore: number;
    evaluationCount: number;
  }>;
  progressTimeline: Array<{
    label: string;
    score: number;
    type: string;
  }>;
  recommendedNextActivity: string;
  improvementPlan: {
    conceptsToRevise: string[];
    technicalTopics: string[];
    communicationTips: string[];
    recommendedResources: VerifiedLearningResource[];
    suggestedNextCategory: InterviewCategory;
  };
}

export function computeInterviewAnalytics(params: {
  student: StudentProfile;
  latestResume: StudentResumeAnalysis | null;
  latestCareerRec: StudentCareerRecommendation | null;
  latestRoadmap: StudentLearningRoadmap | null;
  practiceSessions: StudentInterviewPracticeSession[];
  mockInterviews: StudentMockInterview[];
  evaluations: StudentInterviewEvaluation[];
}): InterviewAnalyticsSummary {
  const {
    student,
    latestResume,
    latestCareerRec,
    latestRoadmap,
    practiceSessions,
    mockInterviews,
    evaluations,
  } = params;

  const totalPracticeQuestions = practiceSessions.reduce(
    (sum, s) => sum + s.answeredCount,
    0
  );
  const completedPracticeSessions = practiceSessions.filter(
    (s) => s.status === "completed"
  ).length;
  const completedMockInterviews = mockInterviews.filter(
    (m) => m.status === "completed"
  ).length;

  const scoredEvaluations = evaluations.filter(
    (e) =>
      typeof e.evaluation.overallScore === "number" &&
      Number.isFinite(e.evaluation.overallScore)
  );
  const scoredMocks = mockInterviews.filter(
    (m) =>
      m.status === "completed" &&
      m.report &&
      typeof m.report.overallScore === "number"
  );

  const allNumericScores = [
    ...scoredEvaluations.map((e) => e.evaluation.overallScore as number),
    ...scoredMocks.map((m) => m.report!.overallScore as number),
  ];

  const averageEvaluationScore =
    allNumericScores.length > 0
      ? Math.round(
          (allNumericScores.reduce((a, b) => a + b, 0) / allNumericScores.length) * 10
        ) / 10
      : null;

  const totalCompleted = completedPracticeSessions + completedMockInterviews;
  let interviewPrepLevel = "Getting Started";
  if (totalCompleted >= 5 && (averageEvaluationScore ?? 0) >= 80) {
    interviewPrepLevel = "Advanced Readiness";
  } else if (totalCompleted >= 2 && (averageEvaluationScore ?? 0) >= 65) {
    interviewPrepLevel = "Building Momentum";
  } else if (totalCompleted >= 1 || totalPracticeQuestions > 0) {
    interviewPrepLevel = "Active Foundation";
  }

  // Category aggregation strictly from actual stored evaluations
  const catBuckets = new Map<string, number[]>();
  for (const ev of scoredEvaluations) {
    const arr = catBuckets.get(ev.category) ?? [];
    arr.push(ev.evaluation.overallScore as number);
    catBuckets.set(ev.category, arr);
  }
  const categoryPerformance = Array.from(catBuckets.entries())
    .map(([category, scores]) => ({
      category,
      averageScore: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      evaluationCount: scores.length,
    }))
    .sort((a, b) => a.averageScore - b.averageScore);

  // Weak areas aggregated strictly from actual missingConcepts, mock improvements, and low-scoring categories
  const improvementCounter = new Map<string, number>();
  for (const ev of evaluations) {
    for (const mc of ev.evaluation.missingConcepts) {
      const key = mc.trim();
      if (key) improvementCounter.set(key, (improvementCounter.get(key) ?? 0) + 1);
    }
  }
  for (const m of mockInterviews) {
    for (const c of m.report?.conceptsToRevise ?? []) {
      const key = c.trim();
      if (key) improvementCounter.set(key, (improvementCounter.get(key) ?? 0) + 1);
    }
  }

  const skillAreasNeedingImprovement: Array<{
    area: string;
    averageScore: number | null;
    mentionCount: number;
  }> = [];

  for (const cat of categoryPerformance.slice(0, 3)) {
    if (cat.averageScore < 75) {
      skillAreasNeedingImprovement.push({
        area: cat.category,
        averageScore: cat.averageScore,
        mentionCount: cat.evaluationCount,
      });
    }
  }

  for (const [area, count] of Array.from(improvementCounter.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)) {
    if (!skillAreasNeedingImprovement.some((s) => s.area === area)) {
      skillAreasNeedingImprovement.push({
        area,
        averageScore: null,
        mentionCount: count,
      });
    }
  }

  // Timeline strictly from actual stored sessions/evaluations
  const timelinePoints: Array<{ ts: number; label: string; score: number; type: string }> = [];
  practiceSessions.forEach((s, idx) => {
    if (typeof s.averageScore === "number") {
      timelinePoints.push({
        ts: s.completedAtMs ?? s.startedAtMs ?? idx,
        label: `Practice #${idx + 1}`,
        score: Math.round(s.averageScore),
        type: "Practice",
      });
    }
  });
  scoredMocks.forEach((m, idx) => {
    timelinePoints.push({
      ts: m.completedAtMs ?? m.startedAtMs ?? idx,
      label: `Mock #${idx + 1}`,
      score: Math.round(m.report!.overallScore as number),
      type: "Mock",
    });
  });
  timelinePoints.sort((a, b) => a.ts - b.ts);
  const progressTimeline = timelinePoints.map(({ label, score, type }) => ({
    label,
    score,
    type,
  }));

  // Personalized Improvement Plan tied to actual career profile + roadmap + evaluations
  const targetRole =
    student.targetGoal ||
    latestCareerRec?.recommendations[0]?.title ||
    latestRoadmap?.careerTitle ||
    "Software Engineer";

  const matchedCareer = CAREER_PROFILES.find(
    (c) =>
      c.id === latestCareerRec?.topCareerId ||
      c.title.toLowerCase() === targetRole.toLowerCase()
  );

  const missingCareerSkills =
    latestRoadmap?.skillGapSummary.missingRequiredSkills ??
    latestCareerRec?.recommendations[0]?.missingSkills ??
    matchedCareer?.requiredTechnicalSkills ??
    [];

  const conceptsToRevise = Array.from(
    new Set([
      ...evaluations.flatMap((e) => e.evaluation.missingConcepts),
      ...mockInterviews.flatMap((m) => m.report?.conceptsToRevise ?? []),
    ])
  ).slice(0, 6);

  const communicationTips = Array.from(
    new Set([
      ...evaluations.flatMap((e) => e.evaluation.improvements),
      ...mockInterviews.flatMap((m) => m.report?.communicationFeedback ?? []),
    ])
  ).slice(0, 5);

  const technicalTopics = Array.from(
    new Set([
      ...missingCareerSkills,
      ...(latestResume?.missingOrUnderrepresentedSkills?.map((s) => s.skill) ?? []),
    ])
  ).slice(0, 6);

  const { matched: recommendedResources } = findVerifiedResourcesForSkills([
    ...technicalTopics,
    ...(matchedCareer?.requiredTechnicalSkills ?? []),
  ]);

  const suggestedNextCategory: InterviewCategory =
    categoryPerformance[0]?.category && INTERVIEW_CATEGORIES.includes(categoryPerformance[0].category as InterviewCategory)
      ? (categoryPerformance[0].category as InterviewCategory)
      : latestResume && latestResume.projects.length > 0
        ? "Project-Based Questions"
        : isCategoryRelevantToRole("React", targetRole) && targetRole.toLowerCase().includes("react")
          ? "React"
          : "Programming Fundamentals";

  const recommendedNextActivity =
    completedPracticeSessions === 0
      ? `Generate and complete a ${suggestedNextCategory} practice set aligned to ${targetRole}.`
      : completedMockInterviews === 0
        ? `Run a 4-question Mixed Mock Interview for ${targetRole} to practice adaptive follow-ups.`
        : `Focus your next session on ${suggestedNextCategory} to address recorded rubric gaps.`;

  return {
    totalPracticeQuestions,
    completedPracticeSessions,
    completedMockInterviews,
    totalScoredEvaluations: allNumericScores.length,
    averageEvaluationScore,
    interviewPrepLevel,
    skillAreasNeedingImprovement,
    categoryPerformance,
    progressTimeline,
    recommendedNextActivity,
    improvementPlan: {
      conceptsToRevise,
      technicalTopics,
      communicationTips,
      recommendedResources: recommendedResources.slice(0, 5),
      suggestedNextCategory,
    },
  };
}

import { CAREER_PROFILES } from "../data/careerProfiles";
import { evaluateAcademicPerformance } from "./performanceCalculator";
import type {
  CareerComponentAvailability,
  CareerComponentWeights,
  CareerMatchLevel,
  CareerProfile,
  CareerRecommendationItem,
  CareerSourceSummary,
  StudentAssessment,
  StudentProfile,
  StudentResumeAnalysis,
} from "../types/domain";

export const CAREER_BASE_WEIGHTS: CareerComponentWeights = {
  technical: 60,
  academic: 15,
  soft: 10,
  interest: 15,
} as const;

export const MATCHING_METHODOLOGY_DESCRIPTION =
  "Career Compatibility Score uses base weights of 60% Technical Skill Coverage, 15% Academic Alignment, 10% Soft Skill Alignment, and 15% Student Interest Alignment. When a source (such as resume or assessment data) is unavailable, available component weights are proportionally normalized to 100% rather than guessing missing student data. Scores reflect profile alignment—not hiring probability or guaranteed career outcomes.";

/**
 * Curated explicit skill synonym table.
 * Unrelated skills (e.g., Java vs JavaScript, Python vs R) are intentionally NOT mapped.
 */
const TECHNICAL_SKILL_SYNONYMS: Record<string, string> = {
  js: "javascript",
  "javascript es6": "javascript",
  es6: "javascript",
  ecmascript: "javascript",
  ts: "typescript",
  reactjs: "react",
  "react.js": "react",
  nextjs: "next.js",
  "next js": "next.js",
  nodejs: "node.js",
  "node js": "node.js",
  expressjs: "express",
  "express.js": "express",
  html5: "html",
  css3: "css",
  tailwind: "tailwind css",
  tailwindcss: "tailwind css",
  postgres: "postgresql",
  "postgresql database": "postgresql",
  "rest api": "rest apis",
  "restful api": "rest apis",
  "restful apis": "rest apis",
  "rest services": "rest apis",
  sklearn: "scikit-learn",
  "scikit learn": "scikit-learn",
  ml: "machine learning",
  dl: "deep learning",
  "deep neural networks": "deep learning",
  genai: "generative ai",
  "gen ai": "generative ai",
  llm: "generative ai",
  llms: "generative ai",
  "large language models": "generative ai",
  "gemini api": "generative ai",
  "openai api": "generative ai",
  "prompt design": "prompt engineering",
  "retrieval augmented generation": "rag",
  "retrieval-augmented generation": "rag",
  "vector db": "vector databases",
  "vector database": "vector databases",
  oop: "object-oriented programming",
  "object oriented programming": "object-oriented programming",
  spring: "spring boot",
  "spring framework": "spring boot",
  "powerbi": "power bi",
  "microsoft excel": "excel",
  spreadsheets: "excel",
  "data viz": "data visualization",
  charts: "data visualization",
  matplotlib: "data visualization",
  seaborn: "data visualization",
  recharts: "data visualization",
  "statistical analysis": "statistics",
  "probability & statistics": "statistics",
  "unit testing": "testing",
  jest: "testing",
  vitest: "testing",
  pytest: "testing",
  junit: "junit",
  "responsive web design": "responsive design",
  a11y: "accessibility",
  "web accessibility": "accessibility",
  wcag: "accessibility",
  jwt: "authentication",
  oauth: "authentication",
  "oauth2": "authentication",
  "firebase auth": "authentication",
  "github actions": "ci/cd",
  "continuous integration": "ci/cd",
  "jupyter notebook": "jupyter",
  "jupyter notebooks": "jupyter",
};

const SOFT_SKILL_SYNONYMS: Record<string, string> = {
  teamwork: "collaboration",
  "team collaboration": "collaboration",
  "cross-functional collaboration": "collaboration",
  "pair programming": "collaboration",
  "verbal communication": "communication",
  "written communication": "communication",
  "technical writing": "communication",
  "public speaking": "communication",
  presentation: "communication",
  "presentations": "communication",
  "critical thinking": "analytical thinking",
  "analytical": "analytical thinking",
  "data-driven thinking": "analytical thinking",
  "troubleshooting": "problem solving",
  "debugging": "problem solving",
  "root cause analysis": "problem solving",
  mentorship: "leadership",
  mentoring: "leadership",
  "ownership": "ownership",
  "self-directed": "adaptability",
  "fast learner": "adaptability",
  "detail-oriented": "attention to detail",
  "detail oriented": "attention to detail",
  "research": "research mindset",
  "product sense": "product thinking",
  "storytelling with data": "storytelling",
};

function normalizeToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_/]+/g, " ")
    .replace(/\s+/g, " ");
}

export function canonicalizeTechnicalSkill(raw: string): string {
  const norm = normalizeToken(raw);
  return TECHNICAL_SKILL_SYNONYMS[norm] ?? norm;
}

export function canonicalizeSoftSkill(raw: string): string {
  const norm = normalizeToken(raw);
  return SOFT_SKILL_SYNONYMS[norm] ?? norm;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function classifyMatchLevel(score: number): CareerMatchLevel {
  if (score >= 70) return "Strong Match";
  if (score >= 45) return "Moderate Match";
  return "Emerging Match";
}

function computeNormalizedWeights(
  availability: CareerComponentAvailability
): CareerComponentWeights {
  const totalAvailable =
    (availability.technical ? CAREER_BASE_WEIGHTS.technical : 0) +
    (availability.academic ? CAREER_BASE_WEIGHTS.academic : 0) +
    (availability.soft ? CAREER_BASE_WEIGHTS.soft : 0) +
    (availability.interest ? CAREER_BASE_WEIGHTS.interest : 0);

  if (totalAvailable <= 0) {
    return { technical: 0, academic: 0, soft: 0, interest: 0 };
  }

  const rawTech = availability.technical
    ? (CAREER_BASE_WEIGHTS.technical / totalAvailable) * 100
    : 0;
  const rawAcad = availability.academic
    ? (CAREER_BASE_WEIGHTS.academic / totalAvailable) * 100
    : 0;
  const rawSoft = availability.soft
    ? (CAREER_BASE_WEIGHTS.soft / totalAvailable) * 100
    : 0;
  const rawInt = availability.interest
    ? (CAREER_BASE_WEIGHTS.interest / totalAvailable) * 100
    : 0;

  return {
    technical: round1(rawTech),
    academic: round1(rawAcad),
    soft: round1(rawSoft),
    interest: round1(rawInt),
  };
}

function evaluateAcademicAlignment(
  student: StudentProfile,
  latestAssessment: StudentAssessment | null,
  career: CareerProfile
): { available: boolean; score: number | null; summary: string } {
  const trackText = [student.majorOrTrack ?? "", student.targetGoal ?? ""]
    .join(" ")
    .toLowerCase()
    .trim();
  const hasTrackText = trackText.length > 0;
  const hasAssessment = Boolean(latestAssessment);

  if (!hasTrackText && !hasAssessment) {
    return {
      available: false,
      score: null,
      summary:
        "Academic track/goal and performance assessments are not yet recorded; academic component excluded and remaining weights rebalanced.",
    };
  }

  let trackScore = 0;
  let trackNote = "";

  if (hasTrackText) {
    const directMatches = career.relevantAcademicTracks.filter((kw) =>
      trackText.includes(kw)
    );
    const broadStemMatch =
      trackText.includes("engineering") ||
      trackText.includes("computer") ||
      trackText.includes("science") ||
      trackText.includes("math") ||
      trackText.includes("tech") ||
      trackText.includes("software") ||
      trackText.includes("data");

    if (directMatches.length > 0) {
      trackScore = 95;
      trackNote = `Major/goal aligns directly with ${career.title} background (${student.majorOrTrack || student.targetGoal}).`;
    } else if (broadStemMatch) {
      trackScore = 65;
      trackNote = `Quantitative/STEM profile (${student.majorOrTrack || student.targetGoal}) provides adjacent foundation.`;
    } else {
      trackScore = 30;
      trackNote = `Recorded academic focus (${student.majorOrTrack || student.targetGoal}) is outside primary ${career.title} tracks.`;
    }
  }

  if (hasAssessment && latestAssessment) {
    const evalResult = evaluateAcademicPerformance(latestAssessment);
    const api = evalResult.academicPerformanceIndicator;
    if (hasTrackText) {
      const combined = round1(trackScore * 0.6 + api * 0.4);
      return {
        available: true,
        score: combined,
        summary: `${trackNote} Latest assessment indicator is ${api}/100 (${evalResult.riskLevel}).`,
      };
    }
    return {
      available: true,
      score: round1(api),
      summary: `Academic major/track unspecified; scored from latest performance indicator (${api}/100, ${evalResult.riskLevel}).`,
    };
  }

  return {
    available: true,
    score: round1(trackScore),
    summary: `${trackNote} No performance assessment recorded yet.`,
  };
}

function evaluateInterestAlignment(
  interests: string[],
  career: CareerProfile
): { available: boolean; score: number | null; summary: string } {
  if (interests.length === 0) {
    return {
      available: false,
      score: null,
      summary:
        "No student career interests selected; interest component excluded and remaining weights rebalanced.",
    };
  }

  const normalizedStudentInterests = new Set(interests.map(normalizeToken));
  const matchedInterests = career.relatedInterests.filter((ri) =>
    normalizedStudentInterests.has(normalizeToken(ri))
  );

  if (matchedInterests.length >= 2) {
    return {
      available: true,
      score: 100,
      summary: `Strong interest overlap across ${matchedInterests.join(" and ")}.`,
    };
  }

  if (matchedInterests.length === 1) {
    return {
      available: true,
      score: 75,
      summary: `Aligns with selected interest in ${matchedInterests[0]}.`,
    };
  }

  // Adjacent interest check within software/data domains
  const techAdjacent = interests.some((i) => {
    const t = normalizeToken(i);
    return (
      t.includes("web") ||
      t.includes("backend") ||
      t.includes("frontend") ||
      t.includes("data") ||
      t.includes("machine learning") ||
      t.includes("artificial intelligence") ||
      t.includes("cloud")
    );
  });

  if (techAdjacent) {
    return {
      available: true,
      score: 30,
      summary: `Selected interests (${interests.join(", ")}) sit in adjacent computing areas rather than ${career.title}'s core domains.`,
    };
  }

  return {
    available: true,
    score: 0,
    summary: `Selected interests (${interests.join(", ")}) do not overlap with ${career.relatedInterests.join(", ")}.`,
  };
}

export interface CareerMatchingEvaluation {
  insufficientData: boolean;
  sourceSummary: CareerSourceSummary;
  studentInterests: string[];
  availableComponents: CareerComponentAvailability;
  activeWeights: CareerComponentWeights;
  methodologyNote: string;
  recommendations: CareerRecommendationItem[];
}

export function evaluateCareerCompatibility(params: {
  student: StudentProfile;
  latestResume: StudentResumeAnalysis | null;
  latestAssessment: StudentAssessment | null;
}): CareerMatchingEvaluation {
  const { student, latestResume, latestAssessment } = params;
  const studentInterests = (student.careerInterests ?? []).filter((x) => x.trim().length > 0);

  const resumeTechnicalRaw = (latestResume?.technicalSkills ?? []).map((s) => s.name);
  const resumeSoftRaw = (latestResume?.softSkills ?? []).map((s) => s.name);

  const hasTechnicalSkills = resumeTechnicalRaw.length > 0;
  const hasSoftSkills = resumeSoftRaw.length > 0;

  const studentTechSet = new Set(resumeTechnicalRaw.map(canonicalizeTechnicalSkill));
  const studentSoftSet = new Set(resumeSoftRaw.map(canonicalizeSoftSkill));

  const sampleAcademic = evaluateAcademicAlignment(
    student,
    latestAssessment,
    CAREER_PROFILES[0]
  );

  const availableComponents: CareerComponentAvailability = {
    technical: hasTechnicalSkills,
    academic: sampleAcademic.available,
    soft: hasSoftSkills,
    interest: studentInterests.length > 0,
  };

  const activeWeights = computeNormalizedWeights(availableComponents);

  const latestEval = latestAssessment
    ? evaluateAcademicPerformance(latestAssessment)
    : null;

  const academicTrackSummary = [
    student.academicLevel,
    student.majorOrTrack || "",
    student.targetGoal ? `Goal: ${student.targetGoal}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const sourceSummary: CareerSourceSummary = {
    hasResume: Boolean(latestResume),
    resumeAnalysisId: latestResume?.id ?? "",
    resumeFileName: latestResume?.fileName ?? "",
    technicalSkillCount: resumeTechnicalRaw.length,
    softSkillCount: resumeSoftRaw.length,
    hasAssessment: Boolean(latestAssessment),
    assessmentId: latestAssessment?.id ?? "",
    assessmentDate: latestAssessment?.assessmentDate ?? "",
    academicApi: latestEval ? latestEval.academicPerformanceIndicator : null,
    hasAcademicProfile: Boolean(
      (student.majorOrTrack && student.majorOrTrack.trim()) ||
        (student.targetGoal && student.targetGoal.trim())
    ),
    academicTrackSummary,
    hasInterests: studentInterests.length > 0,
  };

  const unavailableNames: string[] = [];
  if (!availableComponents.technical) unavailableNames.push("Technical Skills (no analyzed resume)");
  if (!availableComponents.academic) unavailableNames.push("Academic Alignment (no track or assessment)");
  if (!availableComponents.soft) unavailableNames.push("Soft Skills (no resume soft skills)");
  if (!availableComponents.interest) unavailableNames.push("Career Interests");

  const insufficientData =
    !availableComponents.technical &&
    !availableComponents.academic &&
    !availableComponents.soft &&
    !availableComponents.interest;

  const methodologyNote = insufficientData
    ? "Insufficient student data: upload a resume, add an academic track/assessment, or select career interests to compute compatibility scores."
    : unavailableNames.length === 0
      ? `All 4 signals active: Technical (${activeWeights.technical}%), Academic (${activeWeights.academic}%), Soft Skills (${activeWeights.soft}%), Interests (${activeWeights.interest}%).`
      : `Reweighted across available signals (Technical ${activeWeights.technical}%, Academic ${activeWeights.academic}%, Soft ${activeWeights.soft}%, Interests ${activeWeights.interest}%). Unavailable: ${unavailableNames.join(", ")}.`;

  const recommendations: CareerRecommendationItem[] = CAREER_PROFILES.map((career) => {
    // 1. Technical skill coverage (75% required + 25% optional)
    const matchedRequiredSkills: string[] = [];
    const missingRequiredSkills: string[] = [];

    for (const reqSkill of career.requiredTechnicalSkills) {
      if (studentTechSet.has(canonicalizeTechnicalSkill(reqSkill))) {
        matchedRequiredSkills.push(reqSkill);
      } else {
        missingRequiredSkills.push(reqSkill);
      }
    }

    const matchedOptionalSkills: string[] = [];
    const missingOptionalSkills: string[] = [];

    for (const optSkill of career.importantOptionalSkills) {
      if (studentTechSet.has(canonicalizeTechnicalSkill(optSkill))) {
        matchedOptionalSkills.push(optSkill);
      } else {
        missingOptionalSkills.push(optSkill);
      }
    }

    let technicalScore: number | null = null;
    if (availableComponents.technical) {
      const reqRatio =
        career.requiredTechnicalSkills.length > 0
          ? matchedRequiredSkills.length / career.requiredTechnicalSkills.length
          : 0;
      const optRatio =
        career.importantOptionalSkills.length > 0
          ? matchedOptionalSkills.length / career.importantOptionalSkills.length
          : 0;
      technicalScore = round1(reqRatio * 75 + optRatio * 25);
    }

    // 2. Academic alignment
    const academicEval = evaluateAcademicAlignment(student, latestAssessment, career);

    // 3. Soft skill alignment
    const matchedSoftSkills: string[] = [];
    const missingSoftSkills: string[] = [];
    for (const softSkill of career.relevantSoftSkills) {
      if (studentSoftSet.has(canonicalizeSoftSkill(softSkill))) {
        matchedSoftSkills.push(softSkill);
      } else {
        missingSoftSkills.push(softSkill);
      }
    }

    let softScore: number | null = null;
    let softSkillAlignmentSummary = "";
    if (availableComponents.soft) {
      softScore =
        career.relevantSoftSkills.length > 0
          ? round1((matchedSoftSkills.length / career.relevantSoftSkills.length) * 100)
          : 0;
      softSkillAlignmentSummary =
        matchedSoftSkills.length > 0
          ? `Matched ${matchedSoftSkills.length} of ${career.relevantSoftSkills.length} role soft skills (${matchedSoftSkills.join(", ")}).`
          : `None of the role's highlighted soft skills (${career.relevantSoftSkills.join(", ")}) were explicitly evidenced in the resume.`;
    } else {
      softSkillAlignmentSummary =
        "No soft skills extracted from resume yet; component excluded from weighting.";
    }

    // 4. Interest alignment
    const interestEval = evaluateInterestAlignment(studentInterests, career);

    // Weighted Compatibility Score
    const weightedSum =
      (technicalScore ?? 0) * (activeWeights.technical / 100) +
      (academicEval.score ?? 0) * (activeWeights.academic / 100) +
      (softScore ?? 0) * (activeWeights.soft / 100) +
      (interestEval.score ?? 0) * (activeWeights.interest / 100);

    const compatibilityScore = insufficientData ? 0 : Math.round(weightedSum);
    const matchLevel = classifyMatchLevel(compatibilityScore);

    const missingSkills = [...missingRequiredSkills, ...missingOptionalSkills.slice(0, 3)];

    // Deterministic, honest explanation
    const rationaleParts: string[] = [];
    if (availableComponents.technical) {
      if (matchedRequiredSkills.length > 0) {
        rationaleParts.push(
          `Matches ${matchedRequiredSkills.length}/${career.requiredTechnicalSkills.length} core technical skills (${matchedRequiredSkills.join(", ")})`
        );
      } else {
        rationaleParts.push(
          `0/${career.requiredTechnicalSkills.length} core technical skills matched from the current resume`
        );
      }
    } else {
      rationaleParts.push("Resume technical skills are not yet available");
    }

    if (interestEval.available && (interestEval.score ?? 0) >= 75) {
      rationaleParts.push(interestEval.summary);
    } else if (academicEval.available && (academicEval.score ?? 0) >= 70) {
      rationaleParts.push(academicEval.summary);
    }

    if (missingRequiredSkills.length > 0) {
      rationaleParts.push(
        `Priority core gaps: ${missingRequiredSkills.slice(0, 4).join(", ")}.`
      );
    }

    const whyRecommended = rationaleParts.join(". ").replace(/\.\./g, ".");

    // Practical steps
    const improvementSteps: string[] = [];
    if (!availableComponents.technical) {
      improvementSteps.push(
        "Upload a text-based PDF or DOCX resume in Resume Analyzer to unlock technical skill matching."
      );
    } else if (missingRequiredSkills.length > 0) {
      improvementSteps.push(
        `Build applied project evidence with core required skills: ${missingRequiredSkills
          .slice(0, 3)
          .join(", ")}.`
      );
    }

    if (missingOptionalSkills.length > 0 && improvementSteps.length < 3) {
      improvementSteps.push(
        `Strengthen role readiness by adding ${missingOptionalSkills
          .slice(0, 2)
          .join(" and ")} to your portfolio.`
      );
    }

    if (!sourceSummary.hasAssessment) {
      improvementSteps.push(
        "Log an academic assessment in Performance Analysis to incorporate verified academic momentum."
      );
    }

    for (const step of career.suggestedNextSteps) {
      if (improvementSteps.length >= 4) break;
      if (!improvementSteps.includes(step)) {
        improvementSteps.push(step);
      }
    }

    return {
      careerId: career.id,
      title: career.title,
      description: career.shortDescription,
      compatibilityScore,
      matchLevel,
      componentScores: {
        technical: technicalScore,
        academic: academicEval.score,
        soft: softScore,
        interest: interestEval.score,
      },
      matchedRequiredSkills,
      matchedOptionalSkills,
      missingSkills,
      matchedSoftSkills,
      missingSoftSkills,
      academicAlignmentSummary: academicEval.summary,
      softSkillAlignmentSummary,
      interestAlignmentSummary: interestEval.summary,
      whyRecommended,
      improvementSteps,
    };
  });

  // Sort descending by compatibilityScore, tie-breaking by matchedRequiredSkills count then title
  recommendations.sort((a, b) => {
    if (b.compatibilityScore !== a.compatibilityScore) {
      return b.compatibilityScore - a.compatibilityScore;
    }
    if (b.matchedRequiredSkills.length !== a.matchedRequiredSkills.length) {
      return b.matchedRequiredSkills.length - a.matchedRequiredSkills.length;
    }
    return a.title.localeCompare(b.title);
  });

  return {
    insufficientData,
    sourceSummary,
    studentInterests,
    availableComponents,
    activeWeights,
    methodologyNote,
    recommendations,
  };
}

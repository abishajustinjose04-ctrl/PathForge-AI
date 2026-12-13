import type {
  RiskLevel,
  RiskThresholds,
  StudentAssessmentInput,
} from "../types/domain";

export const PERFORMANCE_WEIGHTS = {
  attendance: 0.3,
  internal: 0.4,
  assignment: 0.3,
} as const;

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = {
  lowRiskMin: 75,
  moderateRiskMin: 50,
};

export type FactorStatus = "Strong" | "Needs Attention" | "Critical";

export interface FactorBreakdown {
  key: "attendance" | "internal" | "assignment";
  label: string;
  weightPercent: number;
  rawSummary: string;
  percentage: number;
  contribution: number;
  maxContribution: number;
  status: FactorStatus;
  explanation: string;
}

export interface PerformanceEvaluation {
  attendancePercentage: number;
  internalPercentage: number;
  assignmentPercentage: number;
  previousExamPercentage: number;
  internalVsPreviousDelta: number;
  academicPerformanceIndicator: number;
  riskLevel: RiskLevel;
  contributions: {
    attendance: number;
    internal: number;
    assignment: number;
  };
  factors: FactorBreakdown[];
  studyHoursStatus: "Strong" | "Moderate" | "Low";
  reasons: string[];
  recommendations: string[];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function classifyFactor(pct: number): FactorStatus {
  if (pct >= 75) return "Strong";
  if (pct >= 50) return "Needs Attention";
  return "Critical";
}

export function normalizePercentage(marks: number, maxMarks: number): number {
  if (!Number.isFinite(marks) || !Number.isFinite(maxMarks) || maxMarks <= 0) {
    return 0;
  }
  return round1(Math.max(0, Math.min(100, (marks / maxMarks) * 100)));
}

export function evaluateAcademicPerformance(
  assessment: Pick<
    StudentAssessmentInput,
    | "attendancePercentage"
    | "internalMarks"
    | "internalMaxMarks"
    | "assignmentMarks"
    | "assignmentMaxMarks"
    | "studyHoursPerWeek"
    | "previousExamMarks"
    | "previousExamMaxMarks"
  >,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): PerformanceEvaluation {
  const attendancePercentage = round1(
    Math.max(0, Math.min(100, assessment.attendancePercentage))
  );
  const internalPercentage = normalizePercentage(
    assessment.internalMarks,
    assessment.internalMaxMarks
  );
  const assignmentPercentage = normalizePercentage(
    assessment.assignmentMarks,
    assessment.assignmentMaxMarks
  );
  const previousExamPercentage = normalizePercentage(
    assessment.previousExamMarks,
    assessment.previousExamMaxMarks
  );

  const internalVsPreviousDelta = round1(
    internalPercentage - previousExamPercentage
  );

  const attendanceContribution = round1(
    attendancePercentage * PERFORMANCE_WEIGHTS.attendance
  );
  const internalContribution = round1(
    internalPercentage * PERFORMANCE_WEIGHTS.internal
  );
  const assignmentContribution = round1(
    assignmentPercentage * PERFORMANCE_WEIGHTS.assignment
  );

  const academicPerformanceIndicator = round1(
    attendancePercentage * PERFORMANCE_WEIGHTS.attendance +
      internalPercentage * PERFORMANCE_WEIGHTS.internal +
      assignmentPercentage * PERFORMANCE_WEIGHTS.assignment
  );

  let riskLevel: RiskLevel;
  if (academicPerformanceIndicator >= thresholds.lowRiskMin) {
    riskLevel = "Low Risk";
  } else if (academicPerformanceIndicator >= thresholds.moderateRiskMin) {
    riskLevel = "Moderate Risk";
  } else {
    riskLevel = "High Risk";
  }

  const attendanceStatus = classifyFactor(attendancePercentage);
  const internalStatus = classifyFactor(internalPercentage);
  const assignmentStatus = classifyFactor(assignmentPercentage);

  const factors: FactorBreakdown[] = [
    {
      key: "attendance",
      label: "Attendance",
      weightPercent: 30,
      rawSummary: `${attendancePercentage}%`,
      percentage: attendancePercentage,
      contribution: attendanceContribution,
      maxContribution: 30,
      status: attendanceStatus,
      explanation:
        attendanceStatus === "Strong"
          ? `Consistent attendance (${attendancePercentage}%) contributes ${attendanceContribution} of 30 weighted points.`
          : attendanceStatus === "Needs Attention"
            ? `Attendance (${attendancePercentage}%) is below the 75% benchmark, contributing ${attendanceContribution} of 30 weighted points.`
            : `Attendance (${attendancePercentage}%) is critically low (<50%), contributing only ${attendanceContribution} of 30 weighted points.`,
    },
    {
      key: "internal",
      label: "Internal Examination",
      weightPercent: 40,
      rawSummary: `${assessment.internalMarks} / ${assessment.internalMaxMarks}`,
      percentage: internalPercentage,
      contribution: internalContribution,
      maxContribution: 40,
      status: internalStatus,
      explanation:
        internalStatus === "Strong"
          ? `Internal exam score (${internalPercentage}%) is strong and contributes ${internalContribution} of 40 weighted points.`
          : internalStatus === "Needs Attention"
            ? `Internal exam score (${internalPercentage}%) needs reinforcement, contributing ${internalContribution} of 40 weighted points.`
            : `Internal exam score (${internalPercentage}%) is below 50%, heavily pulling down the indicator (${internalContribution} of 40 points).`,
    },
    {
      key: "assignment",
      label: "Assignments",
      weightPercent: 30,
      rawSummary: `${assessment.assignmentMarks} / ${assessment.assignmentMaxMarks}`,
      percentage: assignmentPercentage,
      contribution: assignmentContribution,
      maxContribution: 30,
      status: assignmentStatus,
      explanation:
        assignmentStatus === "Strong"
          ? `Assignment performance (${assignmentPercentage}%) is strong, contributing ${assignmentContribution} of 30 weighted points.`
          : assignmentStatus === "Needs Attention"
            ? `Assignment score (${assignmentPercentage}%) has room for improvement (${assignmentContribution} of 30 weighted points).`
            : `Assignment score (${assignmentPercentage}%) is critically low (<50%), contributing only ${assignmentContribution} of 30 weighted points.`,
    },
  ];

  const studyHoursStatus =
    assessment.studyHoursPerWeek >= 15
      ? "Strong"
      : assessment.studyHoursPerWeek >= 7
        ? "Moderate"
        : "Low";

  // Exact reasons explaining the assigned risk level
  const reasons: string[] = [];
  if (riskLevel === "Low Risk") {
    reasons.push(
      `Weighted indicator is ${academicPerformanceIndicator}, meeting the Low Risk threshold (>= ${thresholds.lowRiskMin}).`
    );
  } else if (riskLevel === "Moderate Risk") {
    reasons.push(
      `Weighted indicator is ${academicPerformanceIndicator}, falling in the Moderate Risk band (${thresholds.moderateRiskMin} to below ${thresholds.lowRiskMin}).`
    );
  } else {
    reasons.push(
      `Weighted indicator is ${academicPerformanceIndicator}, falling below the ${thresholds.moderateRiskMin} Moderate Risk cutoff.`
    );
  }

  for (const factor of factors) {
    if (factor.status !== "Strong") {
      reasons.push(
        `${factor.label} is ${factor.status.toLowerCase()} at ${factor.percentage}% (lost ${round1(
          factor.maxContribution - factor.contribution
        )} of ${factor.maxContribution} possible weighted points).`
      );
    }
  }

  if (internalVsPreviousDelta <= -8) {
    reasons.push(
      `Internal exam score (${internalPercentage}%) dropped by ${Math.abs(
        internalVsPreviousDelta
      )} percentage points compared to the previous exam (${previousExamPercentage}%).`
    );
  } else if (internalVsPreviousDelta >= 8) {
    reasons.push(
      `Internal exam score (${internalPercentage}%) improved by +${internalVsPreviousDelta} percentage points over the previous exam (${previousExamPercentage}%).`
    );
  }

  if (reasons.length === 1) {
    reasons.push(
      "All three weighted components (Attendance, Internal Examination, and Assignments) are individually at or above 75%."
    );
  }

  // Factor-specific improvement recommendations
  const recommendations: string[] = [];

  if (attendancePercentage < 50) {
    recommendations.push(
      `Prioritize immediate attendance recovery from ${attendancePercentage}% toward at least 75% by auditing schedule conflicts and attending every core lecture.`
    );
  } else if (attendancePercentage < 75) {
    recommendations.push(
      `Raise class attendance from ${attendancePercentage}% to 80%+ to capture missing lecture context and recover ${round1(
        30 - attendanceContribution
      )} weighted indicator points.`
    );
  }

  if (internalPercentage < 50) {
    recommendations.push(
      `Schedule structured topic-by-topic revision and weekly timed practice papers to lift internal exam performance from ${internalPercentage}% above 60%.`
    );
  } else if (internalPercentage < 75) {
    recommendations.push(
      `Target weak exam units through active recall and past-paper drills to move internal exam marks from ${internalPercentage}% into the 75%+ tier.`
    );
  }

  if (assignmentPercentage < 50) {
    recommendations.push(
      `Establish a submission checklist and break assignments into earlier milestones so coursework scores improve from ${assignmentPercentage}%.`
    );
  } else if (assignmentPercentage < 75) {
    recommendations.push(
      `Review grading rubrics before submission and seek instructor feedback early to raise assignment marks from ${assignmentPercentage}% toward 80%+.`
    );
  }

  if (assessment.studyHoursPerWeek < 7) {
    recommendations.push(
      `Current study commitment (${assessment.studyHoursPerWeek} hrs/week) is low; build a realistic 10–12 hrs/week blocked study timetable across core subjects.`
    );
  } else if (
    assessment.studyHoursPerWeek < 12 &&
    (internalPercentage < 75 || assignmentPercentage < 75)
  ) {
    recommendations.push(
      `Increase focused weekly study time from ${assessment.studyHoursPerWeek} hrs/week to 12–15 hrs/week, dedicating extra blocks to exam problem sets.`
    );
  }

  if (internalVsPreviousDelta <= -8 && internalPercentage < 75) {
    recommendations.push(
      `Investigate the ${Math.abs(
        internalVsPreviousDelta
      )}-point drop from the previous exam (${previousExamPercentage}% to ${internalPercentage}%) to address newly introduced syllabus gaps early.`
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      `Maintain current study routine (${assessment.studyHoursPerWeek} hrs/week) and attendance (${attendancePercentage}%), and shift excess capacity toward stretch projects or advanced exam topics.`
    );
  }

  return {
    attendancePercentage,
    internalPercentage,
    assignmentPercentage,
    previousExamPercentage,
    internalVsPreviousDelta,
    academicPerformanceIndicator,
    riskLevel,
    contributions: {
      attendance: attendanceContribution,
      internal: internalContribution,
      assignment: assignmentContribution,
    },
    factors,
    studyHoursStatus,
    reasons,
    recommendations,
  };
}

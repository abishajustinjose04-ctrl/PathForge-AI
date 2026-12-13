import {
  ADMISSION_FAQ_ITEMS,
  DEFAULT_ADMISSION_DOCUMENTS,
  SAMPLE_ADMISSION_COURSES,
  VERIFIED_INSTITUTION_CRITERIA,
} from "../data/admissionData";
import type {
  AdmissionChatAnswerPayload,
  AdmissionCriterionRule,
  AdmissionDocumentChecklistItem,
  AdmissionEligibilityEvaluation,
  AdmissionEligibilityInput,
  AdmissionFaqItem,
  AdmissionQualificationLevel,
  AdmissionSampleCourse,
} from "../types/domain";

export const OFFICIAL_CRITERIA_MISSING_NOTICE =
  "Official eligibility criteria are not configured. Please verify with the institution.";

export const ADMISSION_DISCLAIMER =
  "This assessment is guidance only and does not guarantee admission. Official cutoffs, subject weightages, reservation policies, and deadlines must be verified with the institution's admissions office.";

export function computePercentageFromMarks(params: {
  obtainedMarks: number | null;
  maxMarks: number | null;
  directPercentage: number | null;
}): { percentage: number | null; note: string } {
  const { obtainedMarks, maxMarks, directPercentage } = params;

  if (
    typeof obtainedMarks === "number" &&
    Number.isFinite(obtainedMarks) &&
    typeof maxMarks === "number" &&
    Number.isFinite(maxMarks) &&
    maxMarks > 0
  ) {
    if (obtainedMarks < 0 || obtainedMarks > maxMarks) {
      return {
        percentage: null,
        note: "Obtained marks must be between 0 and maximum marks to calculate a valid percentage.",
      };
    }
    const pct = Math.round((obtainedMarks / maxMarks) * 10000) / 100;
    return {
      percentage: pct,
      note: `Calculated from marks (${obtainedMarks} / ${maxMarks} = ${pct}%).`,
    };
  }

  if (
    typeof directPercentage === "number" &&
    Number.isFinite(directPercentage) &&
    directPercentage >= 0 &&
    directPercentage <= 100
  ) {
    const pct = Math.round(directPercentage * 100) / 100;
    return {
      percentage: pct,
      note: `Using student-entered aggregate percentage (${pct}%).`,
    };
  }

  return {
    percentage: null,
    note: "Percentage could not be computed because complete marks (obtained & maximum) or a valid percentage were not provided.",
  };
}

export function findConfiguredAdmissionCriteria(params: {
  targetCourseId: string;
  preferredInstitution: string;
  qualificationLevel: AdmissionQualificationLevel | "";
  rules?: AdmissionCriterionRule[];
}): AdmissionCriterionRule | null {
  const registry = params.rules ?? VERIFIED_INSTITUTION_CRITERIA;
  if (registry.length === 0) return null;

  const inst = params.preferredInstitution.trim().toLowerCase();
  const courseId = params.targetCourseId.trim().toLowerCase();

  return (
    registry.find((rule) => {
      if (!rule.isVerifiedOfficialRule) return false;
      const courseMatches =
        rule.courseId.toLowerCase() === courseId ||
        rule.courseTitle.toLowerCase() === courseId;
      if (!courseMatches) return false;
      if (inst && rule.institutionName.trim().toLowerCase() !== inst) return false;
      if (
        params.qualificationLevel &&
        rule.qualificationRequired !== params.qualificationLevel
      ) {
        return false;
      }
      return true;
    }) ?? null
  );
}

function isQualificationAlignedWithCourse(
  qualification: AdmissionQualificationLevel,
  course: AdmissionSampleCourse | undefined
): { aligned: boolean; reason: string } {
  if (!course) {
    return {
      aligned: true,
      reason: "Custom target course entered; qualification compatibility requires official verification.",
    };
  }

  if (course.qualificationLevel === "Undergraduate") {
    const ok =
      qualification === "High School / Class 12" ||
      qualification === "Diploma / Polytechnic" ||
      qualification === "Undergraduate Degree";
    return {
      aligned: ok,
      reason: ok
        ? `Qualifying level (${qualification}) generally precedes an undergraduate pathway.`
        : `${qualification} typically does not target an entry-level undergraduate track directly; confirm lateral or second-degree rules.`,
    };
  }

  if (course.qualificationLevel === "Graduate") {
    const ok =
      qualification === "Undergraduate Degree" ||
      qualification === "Graduate / Master's";
    return {
      aligned: ok,
      reason: ok
        ? `Qualifying level (${qualification}) aligns with postgraduate entry prerequisites.`
        : `Postgraduate programs normally require a completed Undergraduate Degree; "${qualification}" may require foundational completion first.`,
    };
  }

  const ok =
    qualification === "Undergraduate Degree" ||
    qualification === "Diploma / Polytechnic" ||
    qualification === "Graduate / Master's";
  return {
    aligned: ok,
    reason: ok
      ? `Qualifying level (${qualification}) aligns with diploma/certificate prerequisites.`
      : `Confirm whether ${qualification} meets the prerequisite credential level for this diploma track.`,
  };
}

export function evaluateAdmissionEligibility(
  input: AdmissionEligibilityInput,
  customRules?: AdmissionCriterionRule[]
): AdmissionEligibilityEvaluation {
  const targetCourse = SAMPLE_ADMISSION_COURSES.find(
    (c) => c.id === input.targetCourseId
  );
  const { percentage, note: percentageNote } = computePercentageFromMarks({
    obtainedMarks: input.obtainedMarks,
    maxMarks: input.maxMarks,
    directPercentage: input.directPercentage,
  });

  const satisfiedCriteria: string[] = [];
  const unmetCriteria: string[] = [];
  const unverifiedCriteria: string[] = [];

  if (input.qualificationLevel) {
    satisfiedCriteria.push(`Qualification provided: ${input.qualificationLevel}`);
  } else {
    unverifiedCriteria.push("Qualification level not specified.");
  }

  if (input.boardOrUniversity.trim()) {
    satisfiedCriteria.push(`Board / University recorded: ${input.boardOrUniversity.trim()}`);
  } else {
    unverifiedCriteria.push("Education board or awarding university not specified.");
  }

  if (percentage !== null) {
    satisfiedCriteria.push(`Computed academic score: ${percentage}%`);
  } else {
    unverifiedCriteria.push("Qualifying marks or aggregate percentage unavailable.");
  }

  if (input.relevantSubjects.length > 0) {
    satisfiedCriteria.push(`Relevant subjects listed: ${input.relevantSubjects.join(", ")}`);
  } else {
    unverifiedCriteria.push("Relevant subject background was not specified.");
  }

  const targetTitle =
    input.targetCourseTitle.trim() || targetCourse?.title || "";

  // Missing minimum required inputs -> Insufficient Information
  const missingEssential =
    !input.qualificationLevel || !targetTitle || percentage === null;

  const matchedRule = findConfiguredAdmissionCriteria({
    targetCourseId: input.targetCourseId || targetTitle,
    preferredInstitution: input.preferredInstitution,
    qualificationLevel: input.qualificationLevel,
    rules: customRules,
  });

  if (missingEssential) {
    if (!targetTitle) {
      unverifiedCriteria.push("Target course not selected or entered.");
    }
    if (!matchedRule) {
      unverifiedCriteria.push(OFFICIAL_CRITERIA_MISSING_NOTICE);
    }

    return {
      status: "insufficient_information",
      computedPercentage: percentage,
      percentageCalculationNote: percentageNote,
      criteriaConfigured: Boolean(matchedRule),
      criteriaNotice: matchedRule
        ? `Evaluated against configured rule: ${matchedRule.institutionName} — ${matchedRule.courseTitle}.`
        : OFFICIAL_CRITERIA_MISSING_NOTICE,
      satisfiedCriteria,
      unmetCriteria,
      unverifiedCriteria,
      guidanceSummary:
        "Insufficient academic information to perform a complete eligibility check. Enter your qualification level, target course, and either obtained/max marks or a verified percentage.",
      disclaimer: ADMISSION_DISCLAIMER,
    };
  }

  // Case A: Verified institutional rule IS configured in registry
  if (matchedRule) {
    let allPassed = true;

    if (matchedRule.qualificationRequired !== input.qualificationLevel) {
      allPassed = false;
      unmetCriteria.push(
        `Requires qualification "${matchedRule.qualificationRequired}" (entered "${input.qualificationLevel}").`
      );
    } else {
      satisfiedCriteria.push(
        `Matches configured qualification requirement (${matchedRule.qualificationRequired}).`
      );
    }

    if (matchedRule.minimumPercentage !== null) {
      if (percentage < matchedRule.minimumPercentage) {
        allPassed = false;
        unmetCriteria.push(
          `Score ${percentage}% is below configured minimum (${matchedRule.minimumPercentage}%).`
        );
      } else {
        satisfiedCriteria.push(
          `Meets configured minimum percentage (${percentage}% >= ${matchedRule.minimumPercentage}%).`
        );
      }
    }

    if (matchedRule.requiredSubjects.length > 0) {
      const normalizedOwned = new Set(
        input.relevantSubjects.map((s) => s.trim().toLowerCase())
      );
      const missingSubjs = matchedRule.requiredSubjects.filter(
        (req) => !normalizedOwned.has(req.trim().toLowerCase())
      );
      if (missingSubjs.length > 0) {
        allPassed = false;
        unmetCriteria.push(`Missing configured prerequisite subjects: ${missingSubjs.join(", ")}.`);
      } else {
        satisfiedCriteria.push(
          `All configured subject prerequisites covered (${matchedRule.requiredSubjects.join(", ")}).`
        );
      }
    }

    if (input.admissionCategory.trim()) {
      unverifiedCriteria.push(
        `Category rules for "${input.admissionCategory.trim()}" must be verified with original certificates at the institution.`
      );
    }

    return {
      status: allPassed ? "eligible" : "potentially_eligible",
      computedPercentage: percentage,
      percentageCalculationNote: percentageNote,
      criteriaConfigured: true,
      criteriaNotice: `Checked against verified rule for ${matchedRule.institutionName} (${matchedRule.courseTitle}).`,
      satisfiedCriteria,
      unmetCriteria,
      unverifiedCriteria,
      guidanceSummary: allPassed
        ? `Based on configured criteria for ${matchedRule.courseTitle}, your submitted academic credentials satisfy the stated baseline requirements. Proceed to verify official seat availability and deadlines.`
        : `Some configured criteria were not met or could not be verified from the current inputs. Review the unmet requirements above and confirm any alternative entry pathways directly with ${matchedRule.institutionName}.`,
      disclaimer: ADMISSION_DISCLAIMER,
    };
  }

  // Case B: Official institution-specific criteria are NOT configured (default honest path)
  const qualAlignment = isQualificationAlignedWithCourse(
    input.qualificationLevel as AdmissionQualificationLevel,
    targetCourse
  );

  if (qualAlignment.aligned) {
    satisfiedCriteria.push(qualAlignment.reason);
  } else {
    unmetCriteria.push(qualAlignment.reason);
  }

  unverifiedCriteria.push(
    OFFICIAL_CRITERIA_MISSING_NOTICE,
    "Institution-specific minimum percentage / cutoff ranks are not configured.",
    "Required entrance exam scores, interview rounds, and seat quotas are unverified."
  );

  if (input.preferredInstitution.trim()) {
    unverifiedCriteria.push(
      `Official prospectus for "${input.preferredInstitution.trim()}" must be consulted directly.`
    );
  }

  if (input.admissionCategory.trim()) {
    unverifiedCriteria.push(
      `Category-specific rules for "${input.admissionCategory.trim()}" are not configured and must be confirmed officially.`
    );
  }

  return {
    status: qualAlignment.aligned ? "potentially_eligible" : "criteria_unavailable",
    computedPercentage: percentage,
    percentageCalculationNote: percentageNote,
    criteriaConfigured: false,
    criteriaNotice: OFFICIAL_CRITERIA_MISSING_NOTICE,
    satisfiedCriteria,
    unmetCriteria,
    unverifiedCriteria,
    guidanceSummary: qualAlignment.aligned
      ? `Your academic profile (${percentage}% at ${input.qualificationLevel}) aligns structurally with ${targetTitle}, making you potentially eligible pending institutional rules. Because official institution criteria are not configured here, confirm cutoffs, subject combinations, and entrance requirements directly with the institution.`
      : `Your current qualification (${input.qualificationLevel}) may not directly match a typical ${targetCourse?.qualificationLevel ?? "target"} entry requirement for ${targetTitle}. Verify lateral-entry or bridging rules directly with the admissions office.`,
    disclaimer: ADMISSION_DISCLAIMER,
  };
}

export function findRelevantAdmissionFaqs(
  question: string,
  limit = 4
): AdmissionFaqItem[] {
  const clean = question.trim().toLowerCase();
  if (!clean) return ADMISSION_FAQ_ITEMS.slice(0, limit);

  const tokens = clean
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const scored = ADMISSION_FAQ_ITEMS.map((item) => {
    let score = 0;
    const haystack = `${item.category} ${item.question} ${item.verifiedAnswer}`.toLowerCase();
    for (const kw of item.keywords) {
      if (clean.includes(kw.toLowerCase())) score += 5;
    }
    for (const token of tokens) {
      if (item.keywords.some((k) => k.toLowerCase().includes(token))) score += 3;
      else if (haystack.includes(token)) score += 1;
    }
    return { item, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .filter((entry) => entry.score > 0)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function buildDeterministicAdmissionFallback(params: {
  question: string;
  studentContext?: string;
  matchedFaqs?: AdmissionFaqItem[];
  fallbackReason?: string;
}): AdmissionChatAnswerPayload {
  const matchedFaqs =
    params.matchedFaqs && params.matchedFaqs.length > 0
      ? params.matchedFaqs
      : findRelevantAdmissionFaqs(params.question, 3);

  const verifiedInformation: string[] = [];
  if (params.studentContext?.trim()) {
    verifiedInformation.push(`Student context provided: ${params.studentContext.trim()}`);
  }
  for (const faq of matchedFaqs) {
    verifiedInformation.push(`[${faq.category} · ${faq.verificationScope}] ${faq.verifiedAnswer}`);
  }

  const answerSummary =
    matchedFaqs.length > 0
      ? matchedFaqs[0].verifiedAnswer
      : "No matching verified FAQ entry covers this specific question, and the live Gemini counselor service is currently unavailable. General admission workflows and official institutional rules should be confirmed directly with the target institution's admissions office.";

  const keyPoints =
    matchedFaqs.length > 0
      ? matchedFaqs.map((f) => `${f.category}: ${f.question}`)
      : [
          "Verify official eligibility criteria, cutoffs, and deadlines directly on the institution portal.",
          "Prepare core academic transcripts, transfer/conduct certificates, and valid ID scans ahead of deadlines.",
        ];

  const generalGuidance =
    matchedFaqs.length > 0
      ? matchedFaqs.map((f) => f.officialVerificationReminder)
      : [
          "Never rely on unofficial cutoff or deadline estimates; always read the current academic year's prospectus.",
        ];

  return {
    answerSummary,
    keyPoints,
    verifiedInformation,
    generalGuidance,
    actionSteps: [
      "Check the official admissions portal of your preferred institution for current-year criteria and closing dates.",
      "Run the Eligibility Checker and review the Document Preparation Checklist in this workspace to organize your records.",
    ],
    uncertaintyNote:
      "Generated using deterministic verified FAQ matching because the Gemini AI service was unavailable. Institution-specific deadlines, cutoffs, fees, and seat availability could not be verified.",
    model: "deterministic-faq-knowledge-base",
    generationMode: "deterministic_fallback",
    matchedFaqIds: matchedFaqs.map((f) => f.id),
    followUpSuggestions: [
      "What documents are commonly required for college admission?",
      "How do I calculate my eligibility?",
    ],
    fallbackReason: params.fallbackReason,
  };
}

export function searchSampleCourses(params: {
  query: string;
  qualificationFilter: string;
  streamFilter: string;
}): AdmissionSampleCourse[] {
  const q = params.query.trim().toLowerCase();
  const qual = params.qualificationFilter.trim();
  const stream = params.streamFilter.trim();

  return SAMPLE_ADMISSION_COURSES.filter((course) => {
    if (qual && qual !== "all" && course.qualificationLevel !== qual) return false;
    if (stream && stream !== "all" && course.stream !== stream) return false;
    if (!q) return true;

    const blob = [
      course.title,
      course.stream,
      course.qualificationLevel,
      course.overview,
      ...course.subjectRequirements,
      ...course.careerPathways,
      ...course.typicalSkillsRequired,
      ...course.relatedStreams,
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(q);
  });
}

export function buildDefaultChecklistItems(): AdmissionDocumentChecklistItem[] {
  const now = Date.now();
  return DEFAULT_ADMISSION_DOCUMENTS.map((doc) => ({
    ...doc,
    status: "pending",
    updatedAtMs: now,
  }));
}

export function computeChecklistStats(items: AdmissionDocumentChecklistItem[]): {
  preparedCount: number;
  totalCount: number;
  completionPercentage: number;
} {
  const totalCount = items.length;
  const preparedCount = items.filter((item) => item.status === "prepared").length;
  const completionPercentage =
    totalCount > 0 ? Math.round((preparedCount / totalCount) * 100) : 0;
  return { preparedCount, totalCount, completionPercentage };
}

import type {
  AdmissionCriterionRule,
  AdmissionDocumentChecklistItem,
  AdmissionFaqItem,
  AdmissionQualificationLevel,
  AdmissionSampleCourse,
} from "../types/domain";

/**
 * Configurable institution-specific criteria registry.
 * Kept empty by default so PathForge AI never fabricates institutional cutoffs,
 * seat quotas, or official rules. Verified institution rules can be appended here
 * once sourced directly from an official admissions prospectus or registrar feed.
 */
export const VERIFIED_INSTITUTION_CRITERIA: AdmissionCriterionRule[] = [];

export const QUALIFICATION_LEVELS: {
  value: AdmissionQualificationLevel;
  label: string;
  description: string;
}[] = [
  {
    value: "High School / Class 12",
    label: "High School / Class 12",
    description: "Secondary school completion / pre-university qualifying stage",
  },
  {
    value: "Diploma / Polytechnic",
    label: "Diploma / Polytechnic",
    description: "Technical diploma or lateral-entry qualifying credential",
  },
  {
    value: "Undergraduate Degree",
    label: "Undergraduate Degree",
    description: "Bachelor's degree (B.Sc., B.Tech., B.E., B.C.A., B.A., B.Com., etc.)",
  },
  {
    value: "Graduate / Master's",
    label: "Graduate / Master's",
    description: "Postgraduate degree for doctoral or specialized fellowships",
  },
  {
    value: "Bootcamp / Equivalent",
    label: "Bootcamp / Equivalent",
    description: "Non-degree technical training or equivalent credential",
  },
];

export const ADMISSION_CATEGORY_OPTIONS: {
  value: string;
  label: string;
  description: string;
}[] = [
  {
    value: "",
    label: "Not specified (Optional)",
    description: "Leave blank unless relevant to an institutional fee or quota check",
  },
  {
    value: "General / Open Merit",
    label: "General / Open Merit",
    description: "Standard merit-based admission category",
  },
  {
    value: "Reserved / Category Quota (Verify Official Rules)",
    label: "Reserved / Category Quota (Verify Official Rules)",
    description: "Institutional category policies require valid certificates & official verification",
  },
  {
    value: "International / NRI",
    label: "International / NRI",
    description: "Cross-border applicant track (passport/visa/equivalence checks apply)",
  },
  {
    value: "Transfer / Lateral Entry",
    label: "Transfer / Lateral Entry",
    description: "Credit transfer or diploma-to-degree lateral entry admission",
  },
];

/**
 * Curated sample course explorer catalogue.
 * Explicitly labeled as sample exploratory pathways — NOT official institution offerings.
 */
export const SAMPLE_ADMISSION_COURSES: AdmissionSampleCourse[] = [
  {
    id: "sample-bsc-cs",
    title: "B.Sc. / B.Tech. Computer Science & Engineering (Sample)",
    qualificationLevel: "Undergraduate",
    stream: "Computer Science & IT",
    subjectRequirements: ["Mathematics", "Physics", "Computer Science / Chemistry (common STEM tracks)"],
    overview:
      "Foundational degree covering algorithms, data structures, computer systems, databases, and software engineering.",
    careerPathways: [
      "Software Developer",
      "Backend Engineer",
      "Systems Engineer",
      "Graduate Computing Studies",
    ],
    typicalSkillsRequired: [
      "Logical problem solving",
      "Introductory programming",
      "Algebra & discrete math",
    ],
    relatedStreams: ["Software Engineering", "Information Technology", "Artificial Intelligence"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-btech-ai-ml",
    title: "B.Tech. Artificial Intelligence & Machine Learning (Sample)",
    qualificationLevel: "Undergraduate",
    stream: "Artificial Intelligence & Data",
    subjectRequirements: ["Mathematics", "Physics", "Chemistry / Computer Science"],
    overview:
      "Undergraduate engineering pathway focused on linear algebra, probability, machine learning models, and applied AI systems.",
    careerPathways: [
      "Machine Learning Engineer",
      "AI Application Developer",
      "Data Scientist",
      "Applied Research Assistant",
    ],
    typicalSkillsRequired: [
      "Calculus & linear algebra",
      "Python programming fundamentals",
      "Statistical reasoning",
    ],
    relatedStreams: ["Computer Science & IT", "Data Science", "Robotics"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-bsc-data-science",
    title: "B.Sc. Data Science & Quantitative Analytics (Sample)",
    qualificationLevel: "Undergraduate",
    stream: "Artificial Intelligence & Data",
    subjectRequirements: ["Mathematics / Statistics", "Any Science or Commerce computing track"],
    overview:
      "Interdisciplinary undergraduate track blending statistical modeling, SQL data pipelines, visualization, and business analytics.",
    careerPathways: [
      "Data Analyst",
      "Business Intelligence Analyst",
      "Junior Data Scientist",
      "Quantitative Operations",
    ],
    typicalSkillsRequired: [
      "Statistics & probability",
      "Spreadsheet & SQL literacy",
      "Analytical communication",
    ],
    relatedStreams: ["Mathematics", "Economics & Analytics", "Computer Applications"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-bca-cloud",
    title: "B.C.A. Software & Cloud Applications (Sample)",
    qualificationLevel: "Undergraduate",
    stream: "Computer Science & IT",
    subjectRequirements: ["High School completion", "Mathematics or Computer Applications (varies by university)"],
    overview:
      "Applied computing degree emphasizing web development, relational databases, networking basics, and cloud deployment.",
    careerPathways: [
      "Full-Stack Developer",
      "Frontend Developer",
      "Cloud Support Associate",
      "MCA / Postgraduate IT",
    ],
    typicalSkillsRequired: [
      "Web fundamentals (HTML/CSS/JS)",
      "Database querying",
      "Team project collaboration",
    ],
    relatedStreams: ["Information Technology", "Web Engineering", "Cloud Computing"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-bdes-ux",
    title: "B.Des. Human-Computer Interaction & Product Design (Sample)",
    qualificationLevel: "Undergraduate",
    stream: "Design & Digital Media",
    subjectRequirements: ["High School completion across any stream", "Portfolio / design aptitude test where required"],
    overview:
      "Studio-led undergraduate pathway covering user research, interaction design, prototyping, and accessibility.",
    careerPathways: [
      "Product Designer",
      "UX Researcher",
      "UI Engineer",
      "Design Systems Specialist",
    ],
    typicalSkillsRequired: [
      "Visual hierarchy & sketching",
      "User empathy & interviewing",
      "Digital prototyping",
    ],
    relatedStreams: ["Frontend Engineering", "Digital Media", "Cognitive Ergonomics"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-msc-applied-ai",
    title: "M.Sc. / M.Tech. Applied AI & Data Systems (Sample)",
    qualificationLevel: "Graduate",
    stream: "Artificial Intelligence & Data",
    subjectRequirements: ["Bachelor's degree in CS, IT, Engineering, Math, or quantitative sciences"],
    overview:
      "Postgraduate specialization in deep learning, NLP, distributed data engineering, and production AI evaluation.",
    careerPathways: [
      "Senior ML Engineer",
      "AI Solutions Architect",
      "Research Engineer",
      "Ph.D. Track",
    ],
    typicalSkillsRequired: [
      "Python & ML frameworks",
      "Multivariate calculus & probability",
      "Research paper literacy",
    ],
    relatedStreams: ["Computer Science", "Computational Mathematics", "Data Engineering"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-mca-enterprise",
    title: "M.C.A. Enterprise Software Engineering (Sample)",
    qualificationLevel: "Graduate",
    stream: "Computer Science & IT",
    subjectRequirements: ["Undergraduate degree (often with Mathematics at Class 12 or Bachelor's level)"],
    overview:
      "Postgraduate professional computing program focused on distributed backend services, cloud security, and enterprise architecture.",
    careerPathways: [
      "Backend Software Engineer",
      "Full-Stack Engineer",
      "Cloud Architect",
      "Technical Lead",
    ],
    typicalSkillsRequired: [
      "Object-oriented programming",
      "API & SQL design",
      "Software testing",
    ],
    relatedStreams: ["Software Engineering", "Cybersecurity", "Cloud Infrastructure"],
    isSampleCatalogue: true,
  },
  {
    id: "sample-pgd-cloud-devops",
    title: "Postgraduate Diploma in Cloud & DevOps Engineering (Sample)",
    qualificationLevel: "Diploma / Certificate",
    stream: "Cloud & Infrastructure",
    subjectRequirements: ["Undergraduate degree or technical diploma in computing/engineering"],
    overview:
      "Applied postgraduate credential focused on Linux systems, container orchestration, CI/CD automation, and observability.",
    careerPathways: [
      "DevOps Engineer",
      "Cloud Infrastructure Engineer",
      "Site Reliability Engineer",
    ],
    typicalSkillsRequired: [
      "Linux CLI & shell scripting",
      "Git workflows",
      "Networking fundamentals",
    ],
    relatedStreams: ["Systems Administration", "Cybersecurity", "Platform Engineering"],
    isSampleCatalogue: true,
  },
];

export const DEFAULT_ADMISSION_DOCUMENTS: Omit<
  AdmissionDocumentChecklistItem,
  "updatedAtMs"
>[] = [
  {
    id: "doc-marksheets",
    title: "Academic Mark Sheets & Transcripts",
    category: "Academic",
    description:
      "Official mark sheets or consolidated transcripts from all completed qualifying examinations (e.g., Class 10, Class 12, or prior degree semesters).",
    applicabilityNote: "Required across almost all undergraduate and postgraduate admissions.",
    status: "pending",
  },
  {
    id: "doc-transfer-cert",
    title: "Transfer Certificate (TC) / Migration Certificate",
    category: "Certificates",
    description:
      "Issued by the most recently attended school, board, or university upon graduation or transfer.",
    applicabilityNote: "Typically required during final seat confirmation or enrollment.",
    status: "pending",
  },
  {
    id: "doc-conduct-cert",
    title: "Conduct / Character Certificate",
    category: "Certificates",
    description:
      "Official conduct or character attestation issued by the head of the previously attended institution.",
    applicabilityNote: "Commonly requested for regular full-time university admissions.",
    status: "pending",
  },
  {
    id: "doc-photo-id",
    title: "Government-Issued Photo Identification",
    category: "Identity & Photos",
    description:
      "Valid official photo ID for identity verification at exam centers and campus counseling (do not upload sensitive ID scans here).",
    applicabilityNote: "Verify accepted ID types (passport, national ID, driver's license) with the institution.",
    status: "pending",
  },
  {
    id: "doc-passport-photos",
    title: "Recent Passport-Size Photographs",
    category: "Identity & Photos",
    description:
      "Both digital scans meeting application pixel limits and printed copies matching the uploaded photo.",
    applicabilityNote: "Confirm background color and dimension rules in the prospectus.",
    status: "pending",
  },
  {
    id: "doc-category-cert",
    title: "Community / Category Certificate (Where Applicable)",
    category: "Certificates",
    description:
      "Valid category, reservation, or income certificate issued by a competent authority if applying under a specific category.",
    applicabilityNote: "Applicable only when claiming category-based eligibility, quotas, or fee concessions.",
    status: "pending",
  },
  {
    id: "doc-entrance-score",
    title: "Entrance Examination Admit Card & Scorecard (Where Applicable)",
    category: "Entrance & Applications",
    description:
      "Official scorecard, rank card, and exam hall ticket if admission uses centralized or institutional entrance tests.",
    applicabilityNote: "Check whether merit is based on entrance scores, qualifying marks, or both.",
    status: "pending",
  },
  {
    id: "doc-provisional-degree",
    title: "Provisional / Degree Certificate or Bonafide Letter",
    category: "Academic",
    description:
      "Degree completion proof for postgraduate tracks, or a bonafide / appearing certificate if final semester results are awaited.",
    applicabilityNote: "Applies primarily to graduate applicants and final-year students.",
    status: "pending",
  },
];

export const ADMISSION_FAQ_ITEMS: AdmissionFaqItem[] = [
  {
    id: "faq-process-steps",
    category: "Application Process",
    question: "What are the typical step-by-step stages of a college admission process?",
    verifiedAnswer:
      "Most formal admissions follow a sequential flow: (1) reviewing the institution's official prospectus and eligibility criteria, (2) registering on the official portal and completing the application form with accurate academic details, (3) uploading required scans and paying any applicable fee, (4) appearing for required entrance exams, interviews, or counseling rounds, and (5) completing document verification and fee payment upon seat allotment.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Exact portal steps, counseling rounds, and fee schedules vary by institution—verify on the official admissions website.",
    keywords: ["process", "step by step", "apply", "stages", "application", "procedure"],
  },
  {
    id: "faq-ug-vs-pg",
    category: "Course Selection",
    question: "What is the key difference between undergraduate and postgraduate admission?",
    verifiedAnswer:
      "Undergraduate admissions evaluate secondary/high school completion (such as Class 12 or equivalent) and sometimes subject prerequisites or general aptitude tests. Postgraduate admissions require a completed (or final-year pending) bachelor's degree in a relevant discipline, place greater weight on undergraduate specialization, academic transcripts, entrance exams, statements of purpose, or interviews.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Confirm degree equivalence and prerequisite credit rules directly with the target university.",
    keywords: ["undergraduate", "postgraduate", "graduate", "difference", "bachelor", "master"],
  },
  {
    id: "faq-eligibility-calc",
    category: "Eligibility",
    question: "How is academic eligibility percentage generally calculated?",
    verifiedAnswer:
      "Aggregate percentage is calculated as (Total Obtained Marks / Total Maximum Marks) × 100 across the subjects specified by the institution or examination board. Some universities evaluate overall aggregate across all subjects, while others calculate aggregate strictly across specific core subjects (e.g., Physics, Chemistry, and Mathematics) or convert CGPA using an institution-approved formula.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Always check whether the institution counts all subjects, best-of subjects, or core prerequisite subjects, and confirm any CGPA conversion rule.",
    keywords: ["calculate", "eligibility", "percentage", "marks", "cgpa", "gpa", "aggregate"],
  },
  {
    id: "faq-documents-common",
    category: "Documents",
    question: "Which documents are commonly requested during college admission?",
    verifiedAnswer:
      "Standard admission verification commonly requests qualifying examination mark sheets/transcripts, a Transfer Certificate (TC) or Migration Certificate, a Conduct/Character Certificate, valid government photo identification, passport-size photographs, entrance exam scorecards (if applicable), and category/income certificates (only if applicable).",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Institutions may require additional affidavits, medical fitness certificates, or attestation formats—check the official checklist before reporting.",
    keywords: ["documents", "certificates", "mark sheet", "transfer", "checklist", "required"],
  },
  {
    id: "faq-entrance-exams",
    category: "Entrance Examinations",
    question: "Do all programs require entrance examinations, or can merit admission apply?",
    verifiedAnswer:
      "Admission pathways generally fall into three models: centralized/national entrance-test merit, institution-specific entrance exams or interviews, or direct qualifying-exam merit based on high school or bachelor's marks. A single institution may use different modes depending on the program.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Verify accepted entrance tests, exam validity windows, and exemption rules on the target institution's official admissions page.",
    keywords: ["entrance", "exam", "test", "merit", "scorecard", "interview"],
  },
  {
    id: "faq-course-selection",
    category: "Course Selection",
    question: "How should a student evaluate courses after their current qualification?",
    verifiedAnswer:
      "Compare target programs across four verifiable dimensions: (1) qualification and subject prerequisites you already satisfy, (2) core curriculum focus and lab/project depth, (3) long-term career or postgraduate pathways aligned with your interests, and (4) official accreditation and recognition status of the awarding university.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Review official syllabi, accreditation status, and faculty/lab details directly on university websites.",
    keywords: ["courses", "pursue", "qualification", "choose", "career", "pathway", "after"],
  },
  {
    id: "faq-scholarships",
    category: "Scholarships",
    question: "What should students verify when exploring admission scholarships or fee waivers?",
    verifiedAnswer:
      "Students should review official institutional financial aid pages and government scholarship portals for verified eligibility rules—such as merit thresholds, family income ceilings, renewal GPA requirements, and whether scholarship applications must be submitted separately before admission deadlines.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "Scholarship amounts, renewal criteria, and deadlines are strictly governed by official awarding bodies—never rely on unofficial estimates.",
    keywords: ["scholarship", "financial aid", "fee", "waiver", "grant", "funding"],
  },
  {
    id: "faq-deadlines",
    category: "Admission Deadlines",
    question: "How should applicants track admission deadlines and application windows safely?",
    verifiedAnswer:
      "Always record dates directly from the institution's official admissions calendar—including registration open/close dates, document correction windows, entrance exam dates, counseling/merit list dates, and fee deposit deadlines. Keep backup scans ready ahead of time to avoid last-day portal congestion.",
    verificationScope: "General Admission Standard",
    officialVerificationReminder:
      "PathForge AI does not store live institution deadlines; always confirm closing dates directly with the official admissions office.",
    keywords: ["deadline", "date", "calendar", "window", "when", "prepare", "applying"],
  },
];

export const SUGGESTED_ADMISSION_QUESTIONS: string[] = [
  "What courses can I pursue after my current qualification?",
  "What documents are commonly required for college admission?",
  "How do I calculate my eligibility?",
  "What is the difference between undergraduate and postgraduate admission?",
  "What should I prepare before applying?",
  "Explain the admission process step by step.",
];

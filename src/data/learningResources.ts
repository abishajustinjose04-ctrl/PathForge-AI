import type { VerifiedLearningResource } from "../types/domain";

/**
 * Curated catalogue of 20 verified, authoritative learning resources.
 * Every URL points strictly to official documentation or established provider learning hubs.
 * Gemini and deterministic roadmaps may ONLY reference IDs from this catalogue.
 */
export const VERIFIED_LEARNING_RESOURCES: VerifiedLearningResource[] = [
  {
    id: "res-python-docs",
    title: "The Python Tutorial",
    provider: "Python Software Foundation",
    primarySkill: "Python",
    skillTags: ["python", "fastapi", "testing"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://docs.python.org/3/tutorial/",
    verifiedDomain: "docs.python.org",
    rationale:
      "Official Python 3 tutorial covering core syntax, data structures, modules, and error handling.",
  },
  {
    id: "res-numpy-quickstart",
    title: "NumPy Quickstart & Fundamentals",
    provider: "NumPy",
    primarySkill: "NumPy",
    skillTags: ["numpy", "statistics", "machine learning"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://numpy.org/doc/stable/user/quickstart.html",
    verifiedDomain: "numpy.org",
    rationale:
      "Authoritative introduction to N-dimensional arrays, vectorization, and broadcasting.",
  },
  {
    id: "res-pandas-intro",
    title: "10 Minutes to pandas",
    provider: "pandas",
    primarySkill: "Pandas",
    skillTags: ["pandas", "data cleaning", "data visualization"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://pandas.pydata.org/docs/user_guide/10min.html",
    verifiedDomain: "pandas.pydata.org",
    rationale:
      "Official walkthrough of DataFrame selection, grouping, reshaping, and missing-data handling.",
  },
  {
    id: "res-sklearn-guide",
    title: "scikit-learn Getting Started Guide",
    provider: "scikit-learn",
    primarySkill: "Scikit-learn",
    skillTags: ["scikit-learn", "machine learning", "feature engineering"],
    resourceType: "Documentation",
    difficultyLevel: "Intermediate",
    url: "https://scikit-learn.org/stable/getting_started.html",
    verifiedDomain: "scikit-learn.org",
    rationale:
      "Official estimator API, pipelines, cross-validation, and baseline classification/regression examples.",
  },
  {
    id: "res-google-mlcc",
    title: "Machine Learning Crash Course",
    provider: "Google Developers",
    primarySkill: "Machine Learning",
    skillTags: ["machine learning", "statistics", "deep learning", "feature engineering"],
    resourceType: "Interactive Course",
    difficultyLevel: "Beginner",
    url: "https://developers.google.com/machine-learning/crash-course",
    verifiedDomain: "developers.google.com",
    rationale:
      "Structured visual lessons on gradient descent, generalization, validation splits, and model evaluation.",
  },
  {
    id: "res-pytorch-basics",
    title: "PyTorch Learn the Basics",
    provider: "PyTorch",
    primarySkill: "PyTorch",
    skillTags: ["pytorch", "deep learning", "machine learning"],
    resourceType: "Tutorial",
    difficultyLevel: "Intermediate",
    url: "https://pytorch.org/tutorials/beginner/basics/intro.html",
    verifiedDomain: "pytorch.org",
    rationale:
      "Step-by-step official PyTorch guide covering tensors, Datasets/DataLoaders, autograd, and training loops.",
  },
  {
    id: "res-huggingface-llm",
    title: "Hugging Face LLM Course",
    provider: "Hugging Face",
    primarySkill: "Generative AI",
    skillTags: ["generative ai", "rag", "prompt engineering", "deep learning"],
    resourceType: "Interactive Course",
    difficultyLevel: "Intermediate",
    url: "https://huggingface.co/learn/llm-course/chapter1/1",
    verifiedDomain: "huggingface.co",
    rationale:
      "Hands-on curriculum explaining transformer models, tokenization, fine-tuning, and retrieval pipelines.",
  },
  {
    id: "res-gemini-api-docs",
    title: "Google AI Gemini API Documentation",
    provider: "Google AI for Developers",
    primarySkill: "Prompt Engineering",
    skillTags: ["generative ai", "prompt engineering", "json schema", "rag"],
    resourceType: "Documentation",
    difficultyLevel: "Intermediate",
    url: "https://ai.google.dev/gemini-api/docs",
    verifiedDomain: "ai.google.dev",
    rationale:
      "Official documentation for structured JSON outputs, system instructions, and server-side SDK calls.",
  },
  {
    id: "res-mdn-web",
    title: "MDN Learn Web Development (HTML & CSS)",
    provider: "MDN Web Docs",
    primarySkill: "HTML",
    skillTags: ["html", "css", "responsive design", "accessibility"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://developer.mozilla.org/en-US/docs/Learn_web_development",
    verifiedDomain: "developer.mozilla.org",
    rationale:
      "Canonical reference and guided modules for semantic HTML, responsive CSS Grid/Flexbox, and WCAG accessibility.",
  },
  {
    id: "res-mdn-js",
    title: "MDN JavaScript Guide",
    provider: "MDN Web Docs",
    primarySkill: "JavaScript",
    skillTags: ["javascript", "rest apis"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
    verifiedDomain: "developer.mozilla.org",
    rationale:
      "Comprehensive official reference for modern JavaScript closures, async/await, modules, and browser APIs.",
  },
  {
    id: "res-ts-handbook",
    title: "The TypeScript Handbook",
    provider: "Microsoft TypeScript",
    primarySkill: "TypeScript",
    skillTags: ["typescript", "javascript", "json schema"],
    resourceType: "Documentation",
    difficultyLevel: "Intermediate",
    url: "https://www.typescriptlang.org/docs/handbook/intro.html",
    verifiedDomain: "www.typescriptlang.org",
    rationale:
      "Official TypeScript guide to static types, narrowing, generics, and safer full-stack API contracts.",
  },
  {
    id: "res-react-learn",
    title: "React Official Learn Documentation",
    provider: "React",
    primarySkill: "React",
    skillTags: ["react", "next.js", "tailwind css", "vite"],
    resourceType: "Tutorial",
    difficultyLevel: "Beginner",
    url: "https://react.dev/learn",
    verifiedDomain: "react.dev",
    rationale:
      "Official component-thinking guide covering state, effects, hooks, and interactive UI patterns.",
  },
  {
    id: "res-nodejs-learn",
    title: "Node.js Official Learn Guide",
    provider: "OpenJS Foundation",
    primarySkill: "Node.js",
    skillTags: ["node.js", "express", "rest apis", "authentication"],
    resourceType: "Documentation",
    difficultyLevel: "Intermediate",
    url: "https://nodejs.org/en/learn/getting-started/introduction-to-nodejs",
    verifiedDomain: "nodejs.org",
    rationale:
      "Official Node.js learning guide covering the event loop, HTTP modules, async programming, and tooling.",
  },
  {
    id: "res-postgres-tutorial",
    title: "PostgreSQL Official SQL Tutorial",
    provider: "PostgreSQL Global Development Group",
    primarySkill: "SQL",
    skillTags: ["sql", "postgresql"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://www.postgresql.org/docs/current/tutorial.html",
    verifiedDomain: "www.postgresql.org",
    rationale:
      "Hands-on official tutorial on relational tables, joins, aggregates, transactions, and queries.",
  },
  {
    id: "res-git-book",
    title: "Pro Git Book",
    provider: "Git SCM",
    primarySkill: "Git",
    skillTags: ["git", "ci/cd"],
    resourceType: "Reference Book",
    difficultyLevel: "Beginner",
    url: "https://git-scm.com/book/en/v2",
    verifiedDomain: "git-scm.com",
    rationale:
      "Official open reference book covering branching, rebasing, pull-request workflows, and internals.",
  },
  {
    id: "res-oracle-java",
    title: "The Java Tutorials",
    provider: "Oracle",
    primarySkill: "Java",
    skillTags: ["java", "object-oriented programming", "junit", "maven"],
    resourceType: "Documentation",
    difficultyLevel: "Beginner",
    url: "https://docs.oracle.com/javase/tutorial/",
    verifiedDomain: "docs.oracle.com",
    rationale:
      "Official Oracle Java guide covering object-oriented principles, collections, generics, and exception handling.",
  },
  {
    id: "res-spring-guides",
    title: "Spring Boot Getting Started Guides",
    provider: "Spring / Broadcom",
    primarySkill: "Spring Boot",
    skillTags: ["spring boot", "java", "rest apis", "microservices"],
    resourceType: "Hands-on Guide",
    difficultyLevel: "Intermediate",
    url: "https://spring.io/guides",
    verifiedDomain: "spring.io",
    rationale:
      "Focused 15-minute implementation guides for REST services, JPA persistence, and Spring Security.",
  },
  {
    id: "res-fastapi-tutorial",
    title: "FastAPI Official User Guide",
    provider: "FastAPI",
    primarySkill: "FastAPI",
    skillTags: ["fastapi", "python", "rest apis", "django", "flask"],
    resourceType: "Documentation",
    difficultyLevel: "Intermediate",
    url: "https://fastapi.tiangolo.com/tutorial/",
    verifiedDomain: "fastapi.tiangolo.com",
    rationale:
      "Official typed Python API tutorial covering Pydantic request validation, dependencies, and OpenAPI docs.",
  },
  {
    id: "res-mslearn-data",
    title: "Microsoft Learn: Data Analytics & Power BI",
    provider: "Microsoft Learn",
    primarySkill: "Data Visualization",
    skillTags: ["data visualization", "power bi", "excel", "statistics"],
    resourceType: "Learning Path",
    difficultyLevel: "Beginner",
    url: "https://learn.microsoft.com/en-us/training/powerplatform/power-bi",
    verifiedDomain: "learn.microsoft.com",
    rationale:
      "Official structured Microsoft Learn path covering data modeling, visual storytelling, and metric dashboards.",
  },
  {
    id: "res-docker-started",
    title: "Docker Official Get Started Guide",
    provider: "Docker",
    primarySkill: "Docker",
    skillTags: ["docker", "linux", "ci/cd", "microservices"],
    resourceType: "Hands-on Guide",
    difficultyLevel: "Intermediate",
    url: "https://docs.docker.com/get-started/",
    verifiedDomain: "docs.docker.com",
    rationale:
      "Step-by-step official guide to writing Dockerfiles, containerizing backend apps, and multi-container Compose.",
  },
];

export const VERIFIED_RESOURCE_MAP: Record<string, VerifiedLearningResource> =
  Object.fromEntries(VERIFIED_LEARNING_RESOURCES.map((item) => [item.id, item]));

export function findVerifiedResourcesForSkills(skills: string[]): {
  matched: VerifiedLearningResource[];
  unmatchedSkills: string[];
} {
  const normalizedSkills = skills
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const matchedMap = new Map<string, VerifiedLearningResource>();
  const unmatchedSkills: string[] = [];

  for (let i = 0; i < skills.length; i++) {
    const rawSkill = skills[i];
    const norm = normalizedSkills[i];
    if (!norm) continue;

    let foundForSkill = false;
    for (const resource of VERIFIED_LEARNING_RESOURCES) {
      const hit =
        resource.primarySkill.toLowerCase() === norm ||
        resource.skillTags.some(
          (tag) => tag === norm || norm.includes(tag) || tag.includes(norm)
        );
      if (hit) {
        matchedMap.set(resource.id, resource);
        foundForSkill = true;
      }
    }

    if (!foundForSkill) {
      unmatchedSkills.push(rawSkill);
    }
  }

  return {
    matched: Array.from(matchedMap.values()),
    unmatchedSkills,
  };
}

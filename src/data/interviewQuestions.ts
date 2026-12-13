import type {
  InterviewCategory,
  InterviewDifficulty,
  MockInterviewType,
} from "../types/domain";

export const INTERVIEW_CATEGORIES: InterviewCategory[] = [
  "Programming Fundamentals",
  "Data Structures & Algorithms",
  "Object-Oriented Programming",
  "Database Management Systems",
  "Operating Systems",
  "Computer Networks",
  "Web Development",
  "Java",
  "Python",
  "React",
  "Backend Development",
  "AI & Machine Learning",
  "Project-Based Questions",
  "Behavioral Questions",
  "HR Questions",
];

export const INTERVIEW_DIFFICULTIES: InterviewDifficulty[] = [
  "Beginner",
  "Intermediate",
  "Advanced",
];

export const MOCK_INTERVIEW_TYPES: {
  value: MockInterviewType;
  label: string;
  description: string;
}[] = [
  {
    value: "Technical",
    label: "Technical Interview",
    description: "Core CS fundamentals, coding concepts, architecture, and project depth",
  },
  {
    value: "Behavioral",
    label: "Behavioral Interview",
    description: "STAR-method scenarios covering teamwork, conflict resolution, and ownership",
  },
  {
    value: "HR",
    label: "HR Interview",
    description: "Motivation, communication clarity, career goals, and situational fit",
  },
  {
    value: "Mixed",
    label: "Mixed Panel (Technical + Behavioral + HR)",
    description: "Balanced blend of technical depth, project defense, and behavioral scenarios",
  },
];

export interface CuratedInterviewPrompt {
  id: string;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  focusTopic: string;
  question: string;
  expectedConcepts: string[];
}

export const CURATED_INTERVIEW_QUESTIONS: CuratedInterviewPrompt[] = [
  // Programming Fundamentals
  {
    id: "cur-pf-1",
    category: "Programming Fundamentals",
    difficulty: "Beginner",
    focusTopic: "Variables, Scope & Functions",
    question:
      "Explain the difference between pass-by-value and pass-by-reference (or passing object references), and give a practical example where misunderstanding this causes a bug.",
    expectedConcepts: ["stack vs heap", "mutation", "immutability", "copying", "side effects"],
  },
  {
    id: "cur-pf-2",
    category: "Programming Fundamentals",
    difficulty: "Intermediate",
    focusTopic: "Recursion vs Iteration",
    question:
      "When would you choose an iterative solution over a recursive one? Discuss call stack memory, base cases, and stack overflow risks.",
    expectedConcepts: ["base case", "call stack", "memory", "stack overflow", "tail recursion", "loop"],
  },
  {
    id: "cur-pf-3",
    category: "Programming Fundamentals",
    difficulty: "Advanced",
    focusTopic: "Concurrency & Race Conditions",
    question:
      "What is a race condition in concurrent programming, and what strategies can you use to prevent shared-state bugs without sacrificing all throughput?",
    expectedConcepts: ["race condition", "mutex", "lock", "atomic", "immutable", "deadlock"],
  },

  // Data Structures & Algorithms
  {
    id: "cur-dsa-1",
    category: "Data Structures & Algorithms",
    difficulty: "Beginner",
    focusTopic: "Arrays vs Linked Lists & Hash Maps",
    question:
      "Compare arrays, linked lists, and hash maps in terms of lookup, insertion, and memory layout. When would you reach for each?",
    expectedConcepts: ["O(1)", "O(n)", "contiguous", "pointer", "hash", "collision"],
  },
  {
    id: "cur-dsa-2",
    category: "Data Structures & Algorithms",
    difficulty: "Intermediate",
    focusTopic: "Graph & Tree Traversals",
    question:
      "Compare Breadth-First Search (BFS) and Depth-First Search (DFS). How do their space complexities differ, and which solves shortest unweighted path?",
    expectedConcepts: ["queue", "stack", "shortest path", "space complexity", "level order", "recursion"],
  },
  {
    id: "cur-dsa-3",
    category: "Data Structures & Algorithms",
    difficulty: "Advanced",
    focusTopic: "Dynamic Programming & Memoization",
    question:
      "How do you recognize when a problem fits dynamic programming rather than a greedy approach? Contrast top-down memoization with bottom-up tabulation.",
    expectedConcepts: ["optimal substructure", "overlapping subproblems", "memoization", "tabulation", "greedy", "state"],
  },

  // Object-Oriented Programming
  {
    id: "cur-oop-1",
    category: "Object-Oriented Programming",
    difficulty: "Beginner",
    focusTopic: "Core OOP Pillars",
    question:
      "Explain encapsulation, abstraction, inheritance, and polymorphism with a real-world software example rather than an animal analogy.",
    expectedConcepts: ["encapsulation", "abstraction", "inheritance", "polymorphism", "interface", "visibility"],
  },
  {
    id: "cur-oop-2",
    category: "Object-Oriented Programming",
    difficulty: "Intermediate",
    focusTopic: "Composition vs Inheritance",
    question:
      "Why do senior engineers often prefer composition over inheritance? Describe a scenario where deep inheritance hierarchies become fragile.",
    expectedConcepts: ["composition", "coupling", "fragile base class", "delegation", "interface", "flexibility"],
  },
  {
    id: "cur-oop-3",
    category: "Object-Oriented Programming",
    difficulty: "Advanced",
    focusTopic: "SOLID Principles",
    question:
      "Walk through the Liskov Substitution Principle and Dependency Inversion Principle, and explain how violating them hurts unit testing.",
    expectedConcepts: ["liskov", "dependency inversion", "abstraction", "mocking", "decoupling", "contract"],
  },

  // Database Management Systems
  {
    id: "cur-dbms-1",
    category: "Database Management Systems",
    difficulty: "Beginner",
    focusTopic: "Primary Keys, Foreign Keys & Joins",
    question:
      "Explain the difference between INNER JOIN, LEFT JOIN, and foreign key constraints in a relational database.",
    expectedConcepts: ["inner join", "left join", "null", "referential integrity", "foreign key", "primary key"],
  },
  {
    id: "cur-dbms-2",
    category: "Database Management Systems",
    difficulty: "Intermediate",
    focusTopic: "Normalization & Indexing",
    question:
      "How do database indexes speed up SELECT queries, and why does adding indexes on every column degrade write performance?",
    expectedConcepts: ["b-tree", "lookup", "insert", "update", "write amplification", "selectivity", "normalization"],
  },
  {
    id: "cur-dbms-3",
    category: "Database Management Systems",
    difficulty: "Advanced",
    focusTopic: "ACID Transactions & Isolation Levels",
    question:
      "Explain the ACID properties of transactions and describe what anomalies (dirty reads, phantom reads) different SQL isolation levels prevent.",
    expectedConcepts: ["atomicity", "consistency", "isolation", "durability", "dirty read", "serializable", "lock"],
  },

  // Operating Systems
  {
    id: "cur-os-1",
    category: "Operating Systems",
    difficulty: "Beginner",
    focusTopic: "Processes vs Threads",
    question:
      "What is the difference between a process and a thread? Which resources are shared among threads in the same process and which remain separate?",
    expectedConcepts: ["address space", "heap", "stack", "registers", "context switch", "isolation"],
  },
  {
    id: "cur-os-2",
    category: "Operating Systems",
    difficulty: "Intermediate",
    focusTopic: "Virtual Memory & Paging",
    question:
      "How does virtual memory work using page tables and a TLB, and what happens during a page fault?",
    expectedConcepts: ["virtual address", "page table", "tlb", "page fault", "swap", "physical memory"],
  },
  {
    id: "cur-os-3",
    category: "Operating Systems",
    difficulty: "Advanced",
    focusTopic: "Deadlock Conditions & Mitigation",
    question:
      "State the four Coffman conditions required for deadlock and explain how real systems break at least one of them in practice.",
    expectedConcepts: ["mutual exclusion", "hold and wait", "no preemption", "circular wait", "lock ordering", "timeout"],
  },

  // Computer Networks
  {
    id: "cur-cn-1",
    category: "Computer Networks",
    difficulty: "Beginner",
    focusTopic: "HTTP, DNS & TCP Basics",
    question:
      "Walk through what happens on the network from the moment a user enters a domain URL in a browser until the first byte of HTML arrives.",
    expectedConcepts: ["dns", "tcp", "handshake", "tls", "http", "ip address"],
  },
  {
    id: "cur-cn-2",
    category: "Computer Networks",
    difficulty: "Intermediate",
    focusTopic: "TCP vs UDP",
    question:
      "Compare TCP and UDP in terms of reliability, ordering, congestion control, and header overhead. Give two real use cases for each.",
    expectedConcepts: ["handshake", "acknowledgment", "retransmission", "latency", "streaming", "packet loss"],
  },
  {
    id: "cur-cn-3",
    category: "Computer Networks",
    difficulty: "Advanced",
    focusTopic: "TLS Handshake & Reverse Proxies",
    question:
      "How does TLS establish encrypted communication using both asymmetric and symmetric cryptography, and why do production architectures place a reverse proxy in front of app servers?",
    expectedConcepts: ["certificate", "asymmetric", "symmetric", "session key", "load balancing", "tls termination"],
  },

  // Web Development
  {
    id: "cur-web-1",
    category: "Web Development",
    difficulty: "Beginner",
    focusTopic: "Semantic HTML & Responsive CSS",
    question:
      "Why does semantic HTML matter for accessibility and SEO, and when would you choose CSS Flexbox versus CSS Grid?",
    expectedConcepts: ["accessibility", "screen reader", "landmarks", "flexbox", "grid", "one-dimensional", "two-dimensional"],
  },
  {
    id: "cur-web-2",
    category: "Web Development",
    difficulty: "Intermediate",
    focusTopic: "Browser Storage, CORS & Security",
    question:
      "Explain why browsers enforce CORS, and compare storing authentication tokens in HttpOnly cookies versus localStorage with respect to XSS and CSRF.",
    expectedConcepts: ["same-origin", "cors", "preflight", "httponly", "xss", "csrf"],
  },
  {
    id: "cur-web-3",
    category: "Web Development",
    difficulty: "Advanced",
    focusTopic: "Core Web Vitals & Caching",
    question:
      "How would you diagnose and improve a web application with slow Largest Contentful Paint (LCP) and excessive layout shifts (CLS)?",
    expectedConcepts: ["lcp", "cls", "bundle size", "lazy loading", "cache-control", "critical rendering path"],
  },

  // Java
  {
    id: "cur-java-1",
    category: "Java",
    difficulty: "Beginner",
    focusTopic: "JVM, String Pool & equals/hashCode",
    question:
      "Explain the contract between equals() and hashCode() in Java and what goes wrong if you override one without the other in a HashMap.",
    expectedConcepts: ["hashcode", "equals", "bucket", "hashmap", "contract", "collision"],
  },
  {
    id: "cur-java-2",
    category: "Java",
    difficulty: "Intermediate",
    focusTopic: "Collections & Streams",
    question:
      "Compare ArrayList, LinkedList, and HashMap performance characteristics, and explain when Java Streams improve readability versus when loops are clearer.",
    expectedConcepts: ["arraylist", "hashmap", "O(1)", "stream", "lazy evaluation", "immutability"],
  },
  {
    id: "cur-java-3",
    category: "Java",
    difficulty: "Advanced",
    focusTopic: "JVM Memory & Spring Boot Architecture",
    question:
      "How does JVM garbage collection manage heap generations, and how does dependency injection work in Spring Boot?",
    expectedConcepts: ["heap", "young generation", "gc", "inversion of control", "bean", "singleton"],
  },

  // Python
  {
    id: "cur-py-1",
    category: "Python",
    difficulty: "Beginner",
    focusTopic: "Lists, Tuples, Dicts & Mutability",
    question:
      "Explain the difference between mutable and immutable types in Python, and why mutable default arguments in function definitions are a common pitfall.",
    expectedConcepts: ["mutable", "immutable", "tuple", "list", "default argument", "none"],
  },
  {
    id: "cur-py-2",
    category: "Python",
    difficulty: "Intermediate",
    focusTopic: "Generators, Decorators & Virtual Environments",
    question:
      "How do Python generators save memory compared to returning full lists, and how does the yield keyword work?",
    expectedConcepts: ["yield", "iterator", "lazy", "memory", "next", "large datasets"],
  },
  {
    id: "cur-py-3",
    category: "Python",
    difficulty: "Advanced",
    focusTopic: "GIL, Asyncio & Multiprocessing",
    question:
      "What is Python's Global Interpreter Lock (GIL), and how do you choose between threading, asyncio, and multiprocessing for I/O-bound versus CPU-bound workloads?",
    expectedConcepts: ["gil", "cpu-bound", "i/o-bound", "asyncio", "multiprocessing", "event loop"],
  },

  // React
  {
    id: "cur-react-1",
    category: "React",
    difficulty: "Beginner",
    focusTopic: "Props, State & Keys",
    question:
      "Why does React require a stable key prop when rendering lists, and why is using an array index as key problematic when items reorder or get deleted?",
    expectedConcepts: ["reconciliation", "re-render", "stable key", "state mismatch", "identity"],
  },
  {
    id: "cur-react-2",
    category: "React",
    difficulty: "Intermediate",
    focusTopic: "Hooks & Effect Cleanup",
    question:
      "Explain how useEffect dependency arrays work and how stale closures or missing cleanup functions cause memory leaks or race conditions in data fetching.",
    expectedConcepts: ["dependency array", "cleanup", "abortcontroller", "stale closure", "re-render"],
  },
  {
    id: "cur-react-3",
    category: "React",
    difficulty: "Advanced",
    focusTopic: "State Architecture & Render Optimization",
    question:
      "How do you decide between local state, lifted state, and React Context? When do useMemo and useCallback actually help versus add unnecessary complexity?",
    expectedConcepts: ["re-render", "context", "referential equality", "memoization", "colocation"],
  },

  // Backend Development
  {
    id: "cur-be-1",
    category: "Backend Development",
    difficulty: "Beginner",
    focusTopic: "RESTful APIs & Status Codes",
    question:
      "Explain REST endpoint design best practices and distinguish between HTTP status codes 400, 401, 403, 404, 429, and 500.",
    expectedConcepts: ["validation", "authentication", "authorization", "rate limit", "idempotency", "status code"],
  },
  {
    id: "cur-be-2",
    category: "Backend Development",
    difficulty: "Intermediate",
    focusTopic: "Validation, Error Handling & Auth",
    question:
      "How do you design server-side input validation and authorization checks so that a client cannot tamper with another user's records?",
    expectedConcepts: ["ownership check", "schema validation", "parameterized", "least privilege", "middleware"],
  },
  {
    id: "cur-be-3",
    category: "Backend Development",
    difficulty: "Advanced",
    focusTopic: "Rate Limiting, Caching & Resilience",
    question:
      "How would you design an API endpoint that calls an external service safely—handling timeouts, rate limits, retries, and graceful degradation?",
    expectedConcepts: ["timeout", "exponential backoff", "circuit breaker", "fallback", "idempotent", "rate limit"],
  },

  // AI & Machine Learning
  {
    id: "cur-ai-1",
    category: "AI & Machine Learning",
    difficulty: "Beginner",
    focusTopic: "Train/Validation/Test Splits & Overfitting",
    question:
      "Explain the difference between training, validation, and test datasets, and describe two concrete symptoms and fixes for overfitting.",
    expectedConcepts: ["overfitting", "generalization", "data leakage", "regularization", "cross-validation"],
  },
  {
    id: "cur-ai-2",
    category: "AI & Machine Learning",
    difficulty: "Intermediate",
    focusTopic: "Evaluation Metrics Beyond Accuracy",
    question:
      "Why is classification accuracy misleading on imbalanced datasets? Compare precision, recall, F1 score, and ROC-AUC with an example.",
    expectedConcepts: ["imbalanced", "precision", "recall", "false positive", "false negative", "f1"],
  },
  {
    id: "cur-ai-3",
    category: "AI & Machine Learning",
    difficulty: "Advanced",
    focusTopic: "RAG, Structured Outputs & Hallucination Control",
    question:
      "When building a production LLM feature, how do retrieval grounding, JSON schema constraints, and deterministic fallbacks prevent hallucinations from breaking user workflows?",
    expectedConcepts: ["grounding", "rag", "schema", "validation", "hallucination", "fallback"],
  },

  // Project-Based Questions (generic templates only used when user supplies custom project description)
  {
    id: "cur-proj-1",
    category: "Project-Based Questions",
    difficulty: "Beginner",
    focusTopic: "Project Architecture & Problem Statement",
    question:
      "Describe the problem your project solves, walk through its high-level architecture from user interface to storage, and explain your individual contribution.",
    expectedConcepts: ["architecture", "frontend", "backend", "database", "contribution", "problem"],
  },
  {
    id: "cur-proj-2",
    category: "Project-Based Questions",
    difficulty: "Intermediate",
    focusTopic: "Technical Challenges, Stack & Error Handling",
    question:
      "Why did you choose your project's technology stack over alternatives, and how did you handle input validation, edge cases, and error states?",
    expectedConcepts: ["tradeoff", "validation", "error handling", "technology stack", "debugging"],
  },
  {
    id: "cur-proj-3",
    category: "Project-Based Questions",
    difficulty: "Advanced",
    focusTopic: "Scaling, Security & Next-Version Improvements",
    question:
      "If your project grew to 10x the current usage or data volume, what bottlenecks would appear first and what architectural improvements would you prioritize?",
    expectedConcepts: ["bottleneck", "indexing", "caching", "security", "testing", "scalability"],
  },

  // Behavioral Questions
  {
    id: "cur-beh-1",
    category: "Behavioral Questions",
    difficulty: "Beginner",
    focusTopic: "Teamwork & Learning Quickly (STAR)",
    question:
      "Tell me about a time you had to learn an unfamiliar tool or concept under a deadline. How did you structure your learning and deliver the work?",
    expectedConcepts: ["situation", "task", "action", "result", "learning", "outcome"],
  },
  {
    id: "cur-beh-2",
    category: "Behavioral Questions",
    difficulty: "Intermediate",
    focusTopic: "Technical Disagreement & Ownership",
    question:
      "Describe a situation where you disagreed with a teammate or peer on a technical or design decision. How did you resolve it constructively?",
    expectedConcepts: ["situation", "evidence", "tradeoff", "listening", "compromise", "result"],
  },
  {
    id: "cur-beh-3",
    category: "Behavioral Questions",
    difficulty: "Advanced",
    focusTopic: "Handling Failure & Post-Mortem Reflection",
    question:
      "Tell me about a mistake or setback in a project that caused delays or bugs. How did you communicate it, fix the root cause, and prevent recurrence?",
    expectedConcepts: ["ownership", "root cause", "communication", "fix", "prevention", "reflection"],
  },

  // HR Questions
  {
    id: "cur-hr-1",
    category: "HR Questions",
    difficulty: "Beginner",
    focusTopic: "Introduction & Role Motivation",
    question:
      "Walk me through your background and explain what specifically draws you to this target role and career path right now.",
    expectedConcepts: ["background", "skills", "interest", "motivation", "goal"],
  },
  {
    id: "cur-hr-2",
    category: "HR Questions",
    difficulty: "Intermediate",
    focusTopic: "Strengths, Growth Areas & Feedback",
    question:
      "What is a technical or professional strength you rely on, and what is one skill area you are actively working to improve with concrete steps?",
    expectedConcepts: ["strength", "example", "weakness", "improvement plan", "feedback"],
  },
  {
    id: "cur-hr-3",
    category: "HR Questions",
    difficulty: "Advanced",
    focusTopic: "Prioritization & Long-Term Trajectory",
    question:
      "When juggling multiple competing academic or project deadlines, how do you prioritize tasks and communicate expectations if scope needs to adjust?",
    expectedConcepts: ["prioritization", "impact", "deadline", "communication", "tradeoffs"],
  },
];

import { FileSearch } from "lucide-react";
import { motion } from "motion/react";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function ResumeAnalyzerPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Document Intelligence"
        title="Resume Analyzer"
        description="Evaluate resume structure, quantified impact bullets, and target-role keyword alignment through secure server-side Gemini analysis."
        icon={FileSearch}
        emptyTitle="Resume Analyzer workspace is ready"
        emptyDescription="Select an active student profile to begin uploading or pasting resume drafts for structured AI evaluation and revision tracking."
        capabilities={[
          {
            title: "Structured Resume Parsing",
            detail: "Extract experience, projects, education, and technical competencies into a structured review.",
          },
          {
            title: "Role Alignment Diagnostics",
            detail: "Compare student experience against target role descriptions without leaking client API keys.",
          },
          {
            title: "Actionable Bullet Refinements",
            detail: "Generate concise, impact-oriented bullet rewrites stored in Firestore AI sessions.",
          },
        ]}
      />
    </motion.div>
  );
}

import { Briefcase } from "lucide-react";
import { motion } from "motion/react";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function CareerRecommendationsPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Pathway Intelligence"
        title="Career Recommendations"
        description="Synthesize student coursework, project history, and goals into tailored role pathways with transparent skill-gap analysis."
        icon={Briefcase}
        emptyTitle="Career Recommendations workspace is ready"
        emptyDescription="Once a student profile and background data are available, Gemini will match candidate strengths against emerging career tracks."
        capabilities={[
          {
            title: "Multi-Track Role Matching",
            detail: "Identify primary, adjacent, and stretch career directions grounded in student aptitude.",
          },
          {
            title: "Competency Gap Breakdown",
            detail: "Highlight missing foundational tools, certifications, or portfolio evidence per target role.",
          },
          {
            title: "Saved Career Briefs",
            detail: "Persist generated career exploration sessions inside Cloud Firestore.",
          },
        ]}
      />
    </motion.div>
  );
}

import { MessageSquareCode } from "lucide-react";
import { motion } from "motion/react";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function InterviewCoachPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Readiness Simulation"
        title="Interview Coach"
        description="Run structured technical, behavioral, and admissions mock interviews with rubric-grounded feedback powered by Gemini."
        icon={MessageSquareCode}
        emptyTitle="Interview Coach workspace is ready"
        emptyDescription="Configure an interview focus area for the active student to practice structured responses and review improvement areas."
        capabilities={[
          {
            title: "Role-Specific Question Sets",
            detail: "Generate behavioral, system design, or academic interview prompts aligned to target goals.",
          },
          {
            title: "STAR & Technical Rubrics",
            detail: "Deliver structured critique on clarity, depth, and measurable outcomes.",
          },
          {
            title: "Session History Archive",
            detail: "Save practice transcripts and coaching notes for longitudinal follow-up.",
          },
        ]}
      />
    </motion.div>
  );
}

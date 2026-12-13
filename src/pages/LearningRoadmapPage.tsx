import { Compass } from "lucide-react";
import { motion } from "motion/react";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function LearningRoadmapPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Curriculum & Milestones"
        title="Learning Roadmap"
        description="Design structured, phase-by-phase skill acquisition timelines linking coursework, capstone builds, and career readiness milestones."
        icon={Compass}
        emptyTitle="Learning Roadmap workspace is ready"
        emptyDescription="Generate sequenced learning milestones tailored to an active student's current academic stage and target career objective."
        capabilities={[
          {
            title: "Phased Skill Sequencing",
            detail: "Break long-term readiness goals into realistic weekly and monthly execution blocks.",
          },
          {
            title: "Capstone Project Prompts",
            detail: "Recommend concrete portfolio deliverables that demonstrate applied competency.",
          },
          {
            title: "Milestone Progress Sync",
            detail: "Track completed roadmap phases per student in Cloud Firestore.",
          },
        ]}
      />
    </motion.div>
  );
}

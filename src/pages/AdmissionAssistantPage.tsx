import { GraduationCap } from "lucide-react";
import { motion } from "motion/react";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function AdmissionAssistantPage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Academic Applications"
        title="Admission Assistant"
        description="Coordinate target university or fellowship applications, essay narrative reviews, and readiness checklists for each student."
        icon={GraduationCap}
        emptyTitle="Admission Assistant workspace is ready"
        emptyDescription="Attach target programs and draft statements to receive structured admissions feedback via the server-side Gemini integration."
        capabilities={[
          {
            title: "Program Fit Alignment",
            detail: "Evaluate reach, target, and foundational academic program options against real student context.",
          },
          {
            title: "Statement of Purpose Review",
            detail: "Critique narrative clarity, academic coherence, and evidence without altering student voice.",
          },
          {
            title: "Checklist & Readiness Tracking",
            detail: "Manage recommendation, transcript, and essay milestones cleanly per applicant.",
          },
        ]}
      />
    </motion.div>
  );
}

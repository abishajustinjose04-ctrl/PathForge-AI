import { LineChart as LineChartIcon } from "lucide-react";
import { motion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { ModuleScaffold } from "../components/ui/ModuleScaffold";

export function PerformancePage() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <ModuleScaffold
        kicker="Academic Telemetry"
        title="Performance Analysis"
        description="Track longitudinal academic progress, subject mastery deltas, and readiness trajectories without fabricated baseline metrics."
        icon={LineChartIcon}
        emptyTitle="No performance assessments recorded"
        emptyDescription="Performance charts will render automatically once real term grades, assessment scores, or project evaluations are logged for the active student."
        capabilities={[
          {
            title: "Term-over-Term Trajectory",
            detail: "Visualize real assessment scores across semesters using Recharts area and radar series.",
          },
          {
            title: "Subject Strength Mapping",
            detail: "Isolate quantitative, writing, and domain-specific strengths from logged academic records.",
          },
          {
            title: "Risk & Momentum Signals",
            detail: "Surface early support recommendations through server-side Gemini synthesis.",
          },
        ]}
      >
        {/* Recharts Container Ready for Real Assessment Series */}
        <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Readiness Trajectory Viewport
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Awaiting logged student assessment entries in Firestore
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-[#71717A]">0 records</span>
          </div>

          <div className="relative h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={[]} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="term"
                  stroke="#52525B"
                  tick={{ fill: "#71717A", fontSize: 12 }}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="#52525B"
                  tick={{ fill: "#71717A", fontSize: 12 }}
                />
                <Area type="monotone" dataKey="score" stroke="#7C3AED" fill="#7C3AED" />
              </AreaChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <p className="text-xs text-[#71717A] bg-[#0E0E12]/80 border border-white/[0.08] px-4 py-2 rounded-lg">
                Chart axes initialized — connect assessment records to plot real trajectories
              </p>
            </div>
          </div>
        </section>
      </ModuleScaffold>
    </motion.div>
  );
}

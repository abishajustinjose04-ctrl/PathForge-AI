import { ArrowRight, BarChart3, Users } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { NAVIGATION_ITEMS } from "../config/navigation";
import { useAuth } from "../contexts/AuthContext";
import { useStudents } from "../contexts/StudentsContext";
import { fetchServerHealth } from "../lib/api";
import type { AcademicLevel, ServerHealthStatus } from "../types/domain";

const ACADEMIC_LEVELS: AcademicLevel[] = [
  "High School",
  "Undergraduate",
  "Graduate",
  "Bootcamp",
  "Other",
];

export function DashboardPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { students, loading, error, retryLoad } = useStudents();
  const [health, setHealth] = useState<ServerHealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((res) => {
        if (active) {
          setHealth(res);
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setHealthError(err instanceof Error ? err.message : "Backend unreachable");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    const activeCount = students.filter((s) => s.status === "active").length;
    const onboardingCount = students.filter((s) => s.status === "onboarding").length;
    return {
      total: students.length,
      active: activeCount,
      onboarding: onboardingCount,
    };
  }, [students]);

  const distributionData = useMemo(() => {
    return ACADEMIC_LEVELS.map((level) => ({
      level,
      count: students.filter((s) => s.academicLevel === level).length,
    }));
  }, [students]);

  const moduleLinks = NAVIGATION_ITEMS.filter((item) => item.path !== "/");

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      <SectionHeader
        kicker="Workspace Overview"
        title={
          userProfile?.displayName
            ? `Welcome back, ${userProfile.displayName.split(" ")[0]}`
            : "PathForge AI Workspace"
        }
        description="Monitor your student roster, verify platform connectivity, and launch intelligence modules from a unified foundation."
        action={
          <Link
            to="/students"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Student Roster</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        }
      />

      {/* Single Unified Metric Strip (no card clutter) */}
      <section
        aria-label="Workspace summary metrics"
        className="bg-[#15151C] border border-white/[0.08] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]"
      >
        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Total Students</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
            {loading ? "—" : counts.total}
          </p>
        </div>
        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Active Profiles</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
            {loading ? "—" : counts.active}
          </p>
        </div>
        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Onboarding</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#D4AF37] mt-1.5">
            {loading ? "—" : counts.onboarding}
          </p>
        </div>
        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Server AI Proxy</p>
          <p className="text-sm font-medium text-[#F4F4F6] mt-2.5 truncate">
            {healthError
              ? "Server Unavailable"
              : health
                ? health.aiConfigured
                  ? `Ready · ${health.model}`
                  : "Awaiting GEMINI_API_KEY"
                : "Checking..."}
          </p>
        </div>
      </section>

      {error && (
        <ErrorState
          title="Could not sync Firestore student roster"
          message={error}
          onRetry={retryLoad}
        />
      )}

      {/* Primary Split: Recharts Roster Visualization + Module Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Student Cohort Breakdown
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Live distribution of your Firestore student profiles by academic stage
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-[#D4AF37] shrink-0" />
          </div>

          {loading ? (
            <LoadingState rows={3} label="Loading cohort breakdown..." />
          ) : students.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No student records in your workspace yet"
              description="Add your first student profile in Student Management to populate real cohort metrics and begin tracking career readiness."
              actionLabel="Add First Student"
              onAction={() => navigate("/students")}
            />
          ) : (
            <div className="h-[280px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distributionData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="level"
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 12 }}
                    tickLine={false}
                    axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="#71717A"
                    tick={{ fill: "#A1A1AA", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(124, 58, 237, 0.08)" }}
                    contentStyle={{
                      backgroundColor: "#1C1C26",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: "8px",
                      color: "#F4F4F6",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Students" fill="#7C3AED" radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6">
          <div className="border-b border-white/[0.06] pb-4 mb-2">
            <h2 className="text-base font-semibold text-[#F4F4F6]">Platform Modules</h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Navigate directly to any section route
            </p>
          </div>
          <ul className="divide-y divide-white/[0.06]">
            {moduleLinks.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <Link
                    to={item.path}
                    className="py-3.5 flex items-center justify-between gap-3 group hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="w-4 h-4 text-[#A78BFA] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F4F4F6] group-hover:text-white truncate">
                          {item.label}
                        </p>
                        <p className="text-xs text-[#71717A] truncate mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#52525B] group-hover:text-[#D4AF37] transition-colors shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </motion.div>
  );
}

import { ArrowRight, BarChart3, ClipboardList, Users } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge } from "../components/performance/RiskBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { SectionHeader } from "../components/ui/SectionHeader";
import { NAVIGATION_ITEMS } from "../config/navigation";
import { useAssessments } from "../contexts/AssessmentsContext";
import { useAuth } from "../contexts/AuthContext";
import { useStudents } from "../contexts/StudentsContext";
import { fetchServerHealth } from "../lib/api";
import { evaluateAcademicPerformance } from "../lib/performanceCalculator";
import type { AcademicLevel, RiskLevel, ServerHealthStatus } from "../types/domain";

const ACADEMIC_LEVELS: AcademicLevel[] = [
  "High School",
  "Undergraduate",
  "Graduate",
  "Bootcamp",
  "Other",
];

type ChartMode = "cohort" | "risk";

export function DashboardPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const {
    students,
    setSelectedStudentId,
    loading: studentsLoading,
    error: studentsError,
    retryLoad: retryStudents,
  } = useStudents();
  const {
    assessmentsByStudent,
    allAssessments,
    loading: assessmentsLoading,
    error: assessmentsError,
    retryLoad: retryAssessments,
  } = useAssessments();

  const [health, setHealth] = useState<ServerHealthStatus | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>("cohort");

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

  const studentNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of students) {
      map[s.id] = s.fullName;
    }
    return map;
  }, [students]);

  const performanceSummary = useMemo(() => {
    let assessedStudentsCount = 0;
    let apiSum = 0;
    const riskCounts: Record<RiskLevel, number> = {
      "Low Risk": 0,
      "Moderate Risk": 0,
      "High Risk": 0,
    };

    for (const student of students) {
      const records = assessmentsByStudent[student.id] ?? [];
      if (records.length > 0) {
        assessedStudentsCount += 1;
        const latestEval = evaluateAcademicPerformance(records[0]);
        apiSum += latestEval.academicPerformanceIndicator;
        riskCounts[latestEval.riskLevel] += 1;
      }
    }

    const averageApi =
      assessedStudentsCount > 0
        ? Math.round((apiSum / assessedStudentsCount) * 10) / 10
        : null;

    return {
      assessedStudentsCount,
      averageApi,
      riskCounts,
    };
  }, [students, assessmentsByStudent]);

  const cohortData: { label: string; count: number; color?: string }[] = useMemo(() => {
    return ACADEMIC_LEVELS.map((level) => ({
      label: level,
      count: students.filter((s) => s.academicLevel === level).length,
    }));
  }, [students]);

  const riskChartData: { label: string; count: number; color?: string }[] = useMemo(
    () => [
      {
        label: "Low Risk",
        count: performanceSummary.riskCounts["Low Risk"],
        color: "#10B981",
      },
      {
        label: "Moderate Risk",
        count: performanceSummary.riskCounts["Moderate Risk"],
        color: "#D4AF37",
      },
      {
        label: "High Risk",
        count: performanceSummary.riskCounts["High Risk"],
        color: "#EF4444",
      },
    ],
    [performanceSummary.riskCounts]
  );

  const recentAssessments = useMemo(
    () =>
      allAssessments.slice(0, 5).map((item) => ({
        assessment: item,
        studentName: studentNameMap[item.studentId] ?? "Student",
        evaluation: evaluateAcademicPerformance(item),
      })),
    [allAssessments, studentNameMap]
  );

  const counts = useMemo(() => {
    const activeCount = students.filter((s) => s.status === "active").length;
    return {
      total: students.length,
      active: activeCount,
    };
  }, [students]);

  const loading = studentsLoading || assessmentsLoading;
  const error = studentsError || assessmentsError;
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
        description="Monitor your student roster, real-time academic risk distribution, and platform readiness from a unified workspace."
        action={
          <div className="flex items-center gap-2.5">
            <Link
              to="/performance"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-sm font-medium text-[#F4F4F6] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Performance Analysis</span>
            </Link>
            <Link
              to="/students"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Student Roster</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        }
      />

      {/* Unified Metric Strip (real Firestore metrics only) */}
      <section
        aria-label="Workspace summary metrics"
        className="bg-[#15151C] border border-white/[0.08] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]"
      >
        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Total Students</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
            {studentsLoading ? "—" : counts.total}
          </p>
          <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
            {studentsLoading ? "Loading..." : `${counts.active} active`}
          </p>
        </div>

        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Students Assessed</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F6] mt-1.5">
            {loading ? "—" : performanceSummary.assessedStudentsCount}
          </p>
          <p className="text-[11px] text-[#71717A] mt-0.5 font-mono-tabular">
            {loading ? "Loading..." : `${allAssessments.length} total records`}
          </p>
        </div>

        <div className="px-5 py-5">
          <p className="text-xs text-[#A1A1AA]">Mean Indicator (API)</p>
          <p className="font-mono-tabular text-2xl font-semibold text-[#D4AF37] mt-1.5">
            {loading
              ? "—"
              : performanceSummary.averageApi !== null
                ? performanceSummary.averageApi
                : "—"}
          </p>
          <p className="text-[11px] text-[#71717A] mt-0.5">
            {performanceSummary.averageApi !== null
              ? "Across latest student snapshots"
              : "No assessments logged"}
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
          title="Could not sync Firestore workspace data"
          message={error}
          onRetry={() => {
            retryStudents();
            retryAssessments();
          }}
        />
      )}

      {/* Primary Split: Recharts Roster/Risk Visualization + Recent Assessments & Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  {chartMode === "cohort"
                    ? "Student Cohort Breakdown"
                    : "Academic Risk Distribution"}
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {chartMode === "cohort"
                    ? "Live distribution of your Firestore student profiles by academic stage"
                    : "Latest rule-based risk tier across assessed students"}
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#0E0E12] border border-white/[0.08] rounded-lg self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setChartMode("cohort")}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartMode === "cohort"
                      ? "bg-[#7C3AED] text-white"
                      : "text-[#A1A1AA] hover:text-[#F4F4F6]"
                  }`}
                >
                  Cohort Stage
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("risk")}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartMode === "risk"
                      ? "bg-[#7C3AED] text-white"
                      : "text-[#A1A1AA] hover:text-[#F4F4F6]"
                  }`}
                >
                  Risk Tiers
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingState rows={3} label="Loading analytics..." />
            ) : students.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No student records in your workspace yet"
                description="Add your first student profile in Student Management to populate real cohort metrics and begin tracking career readiness."
                actionLabel="Add First Student"
                onAction={() => navigate("/students")}
              />
            ) : chartMode === "risk" && performanceSummary.assessedStudentsCount === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No academic assessments recorded yet"
                description="Record at least one student assessment in Performance Analysis to view real rule-based risk distribution."
                actionLabel="Open Performance Analysis"
                onAction={() => navigate("/performance")}
              />
            ) : (
              <div className="h-[260px] w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartMode === "cohort" ? cohortData : riskChartData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.06)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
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
                    <Bar
                      dataKey="count"
                      name="Students"
                      fill="#7C3AED"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                    >
                      {chartMode === "risk" &&
                        riskChartData.map((entry) => (
                          <Cell key={entry.label} fill={entry.color} />
                        ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Recent Assessment Activity */}
          <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#F4F4F6]">
                  Recent Assessment Activity
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Latest academic records saved across your student roster
                </p>
              </div>
              <Link
                to="/performance"
                className="text-xs text-[#A78BFA] hover:underline whitespace-nowrap shrink-0"
              >
                View All
              </Link>
            </div>

            {loading ? (
              <LoadingState rows={2} label="Loading recent assessments..." />
            ) : recentAssessments.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No recent assessments"
                description="Assessments saved in Performance Analysis will appear here with their calculated indicator and risk tier."
                actionLabel={students.length > 0 ? "Record Assessment" : "Add Student First"}
                onAction={() => navigate(students.length > 0 ? "/performance" : "/students")}
              />
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {recentAssessments.map(({ assessment, studentName, evaluation }) => (
                  <li key={assessment.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStudentId(assessment.studentId);
                        navigate("/performance");
                      }}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F4F4F6] truncate">
                          {studentName}
                        </p>
                        <p className="text-xs text-[#71717A] mt-0.5 font-mono-tabular">
                          {assessment.assessmentDate} · Att {evaluation.attendancePercentage}% ·
                          API {evaluation.academicPerformanceIndicator}
                        </p>
                      </div>
                      <RiskBadge level={evaluation.riskLevel} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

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

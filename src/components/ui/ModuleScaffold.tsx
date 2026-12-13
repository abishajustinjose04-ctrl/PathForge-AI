import { ArrowUpRight, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useStudents } from "../../contexts/StudentsContext";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";
import { SectionHeader } from "./SectionHeader";

export interface PlannedCapability {
  title: string;
  detail: string;
}

interface ModuleScaffoldProps {
  title: string;
  kicker: string;
  description: string;
  icon: LucideIcon;
  capabilities: PlannedCapability[];
  emptyTitle: string;
  emptyDescription: string;
  children?: ReactNode;
}

export function ModuleScaffold({
  title,
  kicker,
  description,
  icon: Icon,
  capabilities,
  emptyTitle,
  emptyDescription,
  children,
}: ModuleScaffoldProps) {
  const { students, selectedStudent, loading, error, retryLoad } = useStudents();

  return (
    <div className="space-y-8">
      <SectionHeader
        kicker={kicker}
        title={title}
        description={description}
        action={
          <Link
            to="/students"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-sm font-medium text-[#F4F4F6] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Manage Students</span>
            <ArrowUpRight className="w-4 h-4 text-[#A78BFA]" />
          </Link>
        }
      />

      {loading ? (
        <LoadingState rows={3} label={`Loading ${title} workspace...`} />
      ) : error ? (
        <ErrorState
          title="Could not sync student context"
          message={error}
          onRetry={retryLoad}
        />
      ) : (
        <div className="space-y-8">
          {/* Active Student Context Strip */}
          <div className="bg-[#15151C] border border-white/[0.08] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {selectedStudent ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4 text-[#A78BFA]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F4F4F6] truncate">
                      {selectedStudent.fullName}
                    </p>
                    <p className="text-xs text-[#A1A1AA] truncate">
                      {selectedStudent.academicLevel}
                      {selectedStudent.majorOrTrack ? ` · ${selectedStudent.majorOrTrack}` : ""}
                      {selectedStudent.targetGoal ? ` · Goal: ${selectedStudent.targetGoal}` : ""}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-[#D4AF37] font-medium whitespace-nowrap shrink-0">
                  Active Workspace Context
                </span>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-[#A1A1AA]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#F4F4F6]">
                      No student profile selected
                    </p>
                    <p className="text-xs text-[#A1A1AA]">
                      {students.length === 0
                        ? "Create a student record first to attach analyses to a real profile."
                        : "Select a student from the top bar switcher."}
                    </p>
                  </div>
                </div>
                <Link
                  to="/students"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  Add Student Profile
                </Link>
              </>
            )}
          </div>

          {children}

          {/* Foundation Module Blueprint & Empty State */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <EmptyState
                icon={Icon}
                title={emptyTitle}
                description={emptyDescription}
                secondaryNote="This module route is wired to Firebase Authentication, Cloud Firestore security rules, and the server-side Gemini endpoint ready for feature implementation."
              />
            </div>

            <div className="lg:col-span-5 bg-[#15151C] border border-white/[0.08] rounded-xl p-6">
              <h2 className="text-sm font-semibold text-[#F4F4F6] pb-3 border-b border-white/[0.06]">
                Module Architecture Scope
              </h2>
              <ul className="divide-y divide-white/[0.06]">
                {capabilities.map((cap, index) => (
                  <li key={cap.title} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium text-[#F4F4F6]">{cap.title}</span>
                      <span className="font-mono-tabular text-xs text-[#D4AF37] shrink-0">
                        0{index + 1}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">{cap.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { CheckSquare, Info, RotateCcw, Square } from "lucide-react";
import { useMemo, useState } from "react";
import { useAdmissionAssistant } from "../../contexts/AdmissionAssistantContext";
import { useNotifications } from "../../contexts/NotificationContext";
import { computeChecklistStats } from "../../lib/admissionEngine";
import type { StudentProfile } from "../../types/domain";
import { CustomSelect, type CustomSelectOption } from "../ui/CustomSelect";

interface DocumentChecklistPanelProps {
  student: StudentProfile;
}

export function DocumentChecklistPanel({ student }: DocumentChecklistPanelProps) {
  const {
    getChecklistItemsForStudent,
    toggleChecklistDocument,
    resetChecklistDocuments,
  } = useAdmissionAssistant();
  const { notify } = useNotifications();

  const items = getChecklistItemsForStudent(student.id);
  const stats = useMemo(() => computeChecklistStats(items), [items]);

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const categoryOptions: CustomSelectOption[] = useMemo(
    () => [
      { value: "all", label: "All Document Categories" },
      { value: "Academic", label: "Academic" },
      { value: "Identity & Photos", label: "Identity & Photos" },
      { value: "Certificates", label: "Certificates" },
      { value: "Entrance & Applications", label: "Entrance & Applications" },
    ],
    []
  );

  const visibleItems = useMemo(
    () =>
      categoryFilter === "all"
        ? items
        : items.filter((item) => item.category === categoryFilter),
    [items, categoryFilter]
  );

  const handleToggle = async (itemId: string) => {
    if (busyId) return;
    setBusyId(itemId);
    try {
      await toggleChecklistDocument(student.id, itemId);
    } catch (err) {
      notify({
        type: "error",
        title: "Checklist update failed",
        message:
          err instanceof Error
            ? err.message
            : "Could not save checklist progress to Firestore.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async () => {
    setBusyId("reset");
    try {
      await resetChecklistDocuments(student.id);
      setConfirmReset(false);
      notify({
        type: "success",
        title: "Checklist reset",
        message: `Reset document preparation checklist for ${student.fullName}.`,
      });
    } catch (err) {
      notify({
        type: "error",
        title: "Reset failed",
        message:
          err instanceof Error ? err.message : "Could not reset document checklist.",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Disclaimer */}
      <div className="rounded-xl bg-[#D4AF37]/[0.07] border border-[#D4AF37]/25 px-4 py-3 flex items-start gap-2.5 text-xs text-[#E5C158]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Exact document requirements vary by institution and admission mode. Track preparation readiness here only—<strong>do not upload sensitive government IDs or personal document files</strong>.
        </span>
      </div>

      {/* Progress & Filter Header */}
      <section className="bg-[#15151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#F4F4F6]">
              Document Preparation Checklist
            </h3>
            <p className="text-xs text-[#A1A1AA]">
              Persisted in Firestore for {student.fullName} ·{" "}
              <span className="font-mono-tabular text-[#D4AF37]">
                {stats.preparedCount}/{stats.totalCount} prepared ({stats.completionPercentage}%)
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-56">
              <CustomSelect
                size="sm"
                ariaLabel="Filter checklist by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={categoryOptions}
              />
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === "reset"}
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-xs font-medium text-red-300 hover:bg-red-500/30 cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#E4E4E7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Checklist</span>
              </button>
            )}
          </div>
        </div>

        {/* Completion Progress Bar */}
        <div className="w-full h-2 rounded-full bg-[#0E0E12] overflow-hidden border border-white/[0.06]">
          <div
            className="h-full bg-gradient-to-r from-[#7C3AED] to-[#D4AF37] transition-all duration-300"
            style={{ width: `${stats.completionPercentage}%` }}
          />
        </div>

        {/* Checklist Items */}
        <ul className="divide-y divide-white/[0.06]">
          {visibleItems.map((item) => {
            const prepared = item.status === "prepared";
            const isBusy = busyId === item.id;
            return (
              <li key={item.id} className="py-3.5">
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => handleToggle(item.id)}
                  className="w-full flex items-start justify-between gap-4 text-left hover:bg-white/[0.02] -mx-2 px-2 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {prepared ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#71717A] shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-medium ${
                            prepared
                              ? "text-[#A1A1AA] line-through"
                              : "text-[#F4F4F6]"
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#0E0E12] border border-white/[0.09] text-[#A1A1AA]">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        {item.description}
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Note: {item.applicabilityNote}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-md border shrink-0 ${
                      isBusy
                        ? "border-white/[0.1] text-[#71717A]"
                        : prepared
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-400"
                          : "border-white/[0.1] bg-[#0E0E12] text-[#A1A1AA]"
                    }`}
                  >
                    {isBusy ? "Saving..." : prepared ? "Prepared" : "Pending"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

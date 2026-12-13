import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  ExternalLink,
  RotateCcw,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  findVerifiedResourcesForSkills,
  VERIFIED_RESOURCE_MAP,
} from "../../data/learningResources";
import type {
  RoadmapMilestone,
  RoadmapMilestoneStatus,
  VerifiedLearningResource,
} from "../../types/domain";

interface MilestoneAccordionRowProps {
  milestone: RoadmapMilestone;
  expanded: boolean;
  busy: boolean;
  onToggleExpand: () => void;
  onChangeStatus: (status: RoadmapMilestoneStatus) => void;
  onSaveNotes: (notes: string) => Promise<void>;
}

function getStatusMeta(status: RoadmapMilestoneStatus) {
  if (status === "completed") {
    return {
      label: "Completed",
      textClass: "text-emerald-300",
      Icon: CheckCircle2,
    };
  }
  if (status === "in_progress") {
    return {
      label: "In Progress",
      textClass: "text-[#E5C158]",
      Icon: Clock,
    };
  }
  return {
    label: "Not Started",
    textClass: "text-[#A1A1AA]",
    Icon: Circle,
  };
}

export function MilestoneAccordionRow({
  milestone,
  expanded,
  busy,
  onToggleExpand,
  onChangeStatus,
  onSaveNotes,
}: MilestoneAccordionRowProps) {
  const [noteDraft, setNoteDraft] = useState(milestone.notes);
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setNoteDraft(milestone.notes);
  }, [milestone.id, milestone.notes]);

  const statusMeta = getStatusMeta(milestone.status);
  const StatusIcon = statusMeta.Icon;

  const resources: VerifiedLearningResource[] = milestone.resourceIds
    .map((id) => VERIFIED_RESOURCE_MAP[id])
    .filter((item): item is VerifiedLearningResource => Boolean(item));

  const skillLookup = findVerifiedResourcesForSkills(milestone.skillsCovered);
  const notesChanged = noteDraft.trim() !== milestone.notes.trim();

  const handleSaveNotesClick = async () => {
    setSavingNotes(true);
    try {
      await onSaveNotes(noteDraft.trim());
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div id={`milestone-${milestone.id}`} className="py-4 first:pt-2 last:pb-2">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer group"
        >
          <StatusIcon className={`w-4 h-4 mt-1 shrink-0 ${statusMeta.textClass}`} />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A1A1AA]">
              <span className="font-mono-tabular text-[#D4AF37]">{milestone.weekLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{milestone.estimatedHours} hrs</span>
              <span aria-hidden="true">·</span>
              <span className={statusMeta.textClass}>{statusMeta.label}</span>
            </div>
            <p className="text-sm font-semibold text-[#F4F4F6] group-hover:text-white leading-snug">
              {milestone.title}
            </p>
            <p className="text-xs text-[#71717A] truncate">
              Skills: {milestone.skillsCovered.join(" · ")}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0 pl-7 md:pl-0">
          {milestone.status !== "in_progress" && milestone.status !== "completed" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChangeStatus("in_progress")}
              className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#E5C158] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Start
            </button>
          )}

          {milestone.status !== "completed" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChangeStatus("completed")}
              className="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Mark Complete
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onChangeStatus("in_progress")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reopen</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse milestone details" : "Expand milestone details"}
            className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F6] transition-colors cursor-pointer shrink-0"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 pl-7 space-y-5 border-t border-white/[0.06] pt-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <p className="font-semibold text-[#F4F4F6]">Learning Objective</p>
              <p className="text-[#A1A1AA] leading-relaxed">{milestone.objective}</p>

              {milestone.prerequisites.length > 0 && (
                <div className="pt-2">
                  <p className="font-semibold text-[#F4F4F6]">Prerequisites</p>
                  <p className="text-[#A1A1AA] mt-0.5">
                    {milestone.prerequisites.join(" · ")}
                  </p>
                </div>
              )}

              <div className="pt-2">
                <p className="font-semibold text-[#F4F4F6]">Completion Criteria</p>
                <p className="text-emerald-300/90 mt-0.5 leading-relaxed">
                  {milestone.completionCriteria}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {milestone.practicalExercises.length > 0 && (
                <div>
                  <p className="font-semibold text-[#F4F4F6]">Practical Exercises</p>
                  <ul className="mt-1 space-y-1 text-[#A1A1AA] list-disc list-inside">
                    {milestone.practicalExercises.map((ex, i) => (
                      <li key={`${milestone.id}-ex-${i}`} className="leading-relaxed">
                        {ex}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="font-semibold text-[#F4F4F6]">Mini Project</p>
                <p className="text-[#E4E4E7] mt-0.5 leading-relaxed">
                  {milestone.miniProject}
                </p>
              </div>
            </div>
          </div>

          {/* Verified Learning Resources */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#F4F4F6]">Verified Learning Resources</p>
              <span className="text-[11px] text-[#71717A]">
                Curated official documentation &amp; courses only
              </span>
            </div>

            {resources.length > 0 ? (
              <ul className="divide-y divide-white/[0.06]">
                {resources.map((res) => (
                  <li
                    key={res.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-[#A78BFA] hover:underline"
                      >
                        <span>{res.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                      <p className="text-[11px] text-[#71717A]">
                        {res.provider} · {res.resourceType} · {res.difficultyLevel} ·{" "}
                        {res.verifiedDomain}
                      </p>
                      <p className="text-[#A1A1AA] leading-relaxed">{res.rationale}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[#E5C158] leading-relaxed">
                No pre-verified catalogue link matches this specific topic yet—avoid unverified
                third-party links and consult official language/framework docs directly.
              </p>
            )}

            {skillLookup.unmatchedSkills.length > 0 && resources.length > 0 && (
              <p className="text-[11px] text-[#71717A]">
                Skills without a dedicated catalogue link in this milestone:{" "}
                {skillLookup.unmatchedSkills.join(", ")}.
              </p>
            )}
          </div>

          {/* Personal Learning Notes */}
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`notes-${milestone.id}`}
                className="font-semibold text-[#F4F4F6]"
              >
                Personal Learning Notes
              </label>
              <button
                type="button"
                disabled={!notesChanged || savingNotes || busy}
                onClick={() => void handleSaveNotesClick()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-40 text-xs font-medium text-[#F4F4F6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3 h-3 text-[#D4AF37]" />
                <span>{savingNotes ? "Saving..." : "Save Notes"}</span>
              </button>
            </div>
            <textarea
              id={`notes-${milestone.id}`}
              rows={2}
              maxLength={1000}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Record exercise takeaways, GitHub repo links, blockers, or questions..."
              className="w-full bg-[#0E0E12] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-[#F4F4F6] placeholder-[#52525B] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

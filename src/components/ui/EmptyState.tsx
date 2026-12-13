import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryNote?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryNote,
}: EmptyStateProps) {
  return (
    <div className="border border-white/[0.08] bg-[#15151C] rounded-xl px-6 py-12 text-center">
      <div className="mx-auto w-11 h-11 rounded-lg bg-[#7C3AED]/10 border border-[#7C3AED]/25 flex items-center justify-center mb-4">
        <Icon className="w-5 h-5 text-[#A78BFA]" />
      </div>
      <h3 className="text-base font-semibold text-[#F4F4F6] mb-1.5">{title}</h3>
      <p className="text-sm text-[#A1A1AA] max-w-md mx-auto leading-relaxed">{description}</p>
      {secondaryNote && (
        <p className="mt-3 text-xs text-[#71717A] max-w-md mx-auto">{secondaryNote}</p>
      )}
      {actionLabel && onAction && (
        <div className="mt-6">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

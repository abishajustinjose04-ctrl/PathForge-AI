import type { ReactNode } from "react";

interface SectionHeaderProps {
  title: string;
  description: string;
  kicker?: string;
  action?: ReactNode;
}

export function SectionHeader({
  title,
  description,
  kicker,
  action,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
      <div className="space-y-1.5 max-w-2xl">
        {kicker && (
          <p className="text-xs font-medium text-[#D4AF37] tracking-wide">
            {kicker}
          </p>
        )}
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F4F6]">
          {title}
        </h1>
        <p className="text-sm text-[#A1A1AA] leading-relaxed">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

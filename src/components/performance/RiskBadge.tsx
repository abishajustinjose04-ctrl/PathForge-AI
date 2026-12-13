import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import type { RiskLevel } from "../../types/domain";

interface RiskBadgeProps {
  level: RiskLevel;
  size?: "sm" | "md";
}

export function RiskBadge({ level, size = "sm" }: RiskBadgeProps) {
  const config =
    level === "Low Risk"
      ? {
          icon: ShieldCheck,
          classes: "text-emerald-300 bg-emerald-500/10 border-emerald-500/25",
        }
      : level === "Moderate Risk"
        ? {
            icon: AlertTriangle,
            classes: "text-[#E5C158] bg-[#D4AF37]/10 border-[#D4AF37]/30",
          }
        : {
            icon: ShieldAlert,
            classes: "text-red-300 bg-red-500/10 border-red-500/30",
          };

  const Icon = config.icon;
  const padding = size === "md" ? "px-3 py-1 text-xs" : "px-2 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap shrink-0 ${padding} ${config.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{level}</span>
    </span>
  );
}

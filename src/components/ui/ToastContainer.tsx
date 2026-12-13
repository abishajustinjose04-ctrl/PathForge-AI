import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useNotifications,
  type NotificationType,
} from "../../contexts/NotificationContext";

const STYLE_MAP: Record<
  NotificationType,
  {
    border: string;
    iconColor: string;
    labelColor: string;
    defaultLabel: string;
    Icon: typeof CheckCircle2;
  }
> = {
  success: {
    border: "border-emerald-500/35",
    iconColor: "text-emerald-400",
    labelColor: "text-emerald-300",
    defaultLabel: "Success",
    Icon: CheckCircle2,
  },
  info: {
    border: "border-[#7C3AED]/45",
    iconColor: "text-[#A78BFA]",
    labelColor: "text-[#A78BFA]",
    defaultLabel: "Info",
    Icon: Info,
  },
  warning: {
    border: "border-[#D4AF37]/45",
    iconColor: "text-[#D4AF37]",
    labelColor: "text-[#E5C158]",
    defaultLabel: "Warning",
    Icon: AlertTriangle,
  },
  error: {
    border: "border-red-500/40",
    iconColor: "text-red-400",
    labelColor: "text-red-300",
    defaultLabel: "Error",
    Icon: XCircle,
  },
};

export function ToastContainer() {
  const { notifications, dismissNotification } = useNotifications();

  return (
    <div
      aria-live="polite"
      aria-label="Application notifications"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {notifications.map((item) => {
          const meta = STYLE_MAP[item.type];
          const Icon = meta.Icon;
          const isAlert = item.type === "error" || item.type === "warning";

          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role={isAlert ? "alert" : "status"}
              className={`pointer-events-auto bg-[#15151C]/95 backdrop-blur-md border ${meta.border} rounded-xl px-4 py-3.5 shadow-xl shadow-black/40 flex items-start gap-3`}
            >
              <Icon className={`w-4 h-4 ${meta.iconColor} shrink-0 mt-0.5`} />

              <div className="flex-1 min-w-0 space-y-0.5">
                <p className={`text-xs font-semibold ${meta.labelColor}`}>
                  {item.title || meta.defaultLabel}
                </p>
                <p className="text-xs sm:text-sm text-[#F4F4F6] leading-snug break-words">
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissNotification(item.id)}
                aria-label={`Dismiss ${meta.defaultLabel.toLowerCase()} notification`}
                className="p-1 -mr-1 -mt-0.5 rounded-md text-[#71717A] hover:text-[#F4F4F6] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

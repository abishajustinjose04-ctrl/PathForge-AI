interface LoadingStateProps {
  rows?: number;
  label?: string;
}

export function LoadingState({ rows = 4, label = "Loading workspace data..." }: LoadingStateProps) {
  return (
    <div className="space-y-4" role="status" aria-label={label}>
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
        <div className="h-4 w-44 rounded bg-white/[0.06] animate-pulse" />
        <div className="h-4 w-24 rounded bg-white/[0.05] animate-pulse" />
      </div>
      <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-xl bg-[#15151C]">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-48 rounded bg-white/[0.07] animate-pulse" />
              <div className="h-3 w-72 max-w-full rounded bg-white/[0.04] animate-pulse" />
            </div>
            <div className="h-4 w-20 rounded bg-white/[0.05] animate-pulse shrink-0" />
          </div>
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}

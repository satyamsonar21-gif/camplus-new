/**
 * Lightweight height-matched shimmer skeletons for streamed `<Suspense>`
 * sections inside role overview dashboards (uses `.cp-shimmer` from globals.css).
 */

export function DashboardKpiRowSkeleton({
  columns = 4,
}: {
  readonly columns?: 4 | 5;
}) {
  const gridClass =
    columns === 5
      ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className={gridClass} aria-busy="true" aria-live="polite">
      {Array.from({ length: columns }).map((_, idx) => (
        <div
          key={`kpi-skel-${idx}`}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
        >
          <div className="cp-shimmer h-3 w-24 rounded" />
          <div className="cp-shimmer mt-3 h-7 w-16 rounded-md" />
          <div className="cp-shimmer mt-2.5 h-3 w-28 rounded" />
        </div>
      ))}
    </div>
  );
}

export function DashboardPanelSkeleton({
  rows = 5,
  heightClass = "min-h-[260px]",
}: {
  readonly rows?: number;
  readonly heightClass?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs ${heightClass}`}
      aria-busy="true"
      aria-live="polite"
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="space-y-1.5">
          <div className="cp-shimmer h-4 w-44 rounded" />
          <div className="cp-shimmer h-3 w-64 max-w-full rounded" />
        </div>
        <div className="cp-shimmer h-3.5 w-16 rounded" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={`panel-skel-${idx}`}
            className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 first:border-t-0 first:pt-0"
          >
            <div className="space-y-1.5">
              <div className="cp-shimmer h-3.5 w-36 rounded" />
              <div className="cp-shimmer h-3 w-52 max-w-full rounded" />
            </div>
            <div className="cp-shimmer h-5 w-20 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

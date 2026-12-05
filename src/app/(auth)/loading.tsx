import { RouteProgressBar } from "@/presentation";

export default function AuthLoading() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-slate-50 px-4 cp-institutional-backdrop"
      aria-busy="true"
      aria-live="polite"
    >
      <RouteProgressBar active label="Loading authentication portal..." />
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <div className="cp-shimmer h-4 w-28 rounded" />
        <div className="cp-shimmer h-7 w-48 rounded-md" />
        <div className="cp-shimmer h-4 w-64 rounded" />
        <div className="space-y-3 pt-4">
          <div className="cp-shimmer h-10 w-full rounded-lg" />
          <div className="cp-shimmer h-10 w-full rounded-lg" />
          <div className="cp-shimmer h-10 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

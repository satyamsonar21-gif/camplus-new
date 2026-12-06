import Link from "next/link";
import { ShieldCheckIcon } from "@/presentation";

export default function NotFoundPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="cp-institutional-backdrop flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <section className="cp-card-elevated w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">
          <ShieldCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
          <span>Campus Plus &middot; Resource Not Found (404)</span>
        </span>

        <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Page or Record Not Found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The requested Campus Plus page or grievance record does not exist, was
          moved, or falls outside your current portal route.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 pt-5">
          <Link
            href="/"
            className="rounded-xl bg-indigo-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950"
          >
            Go to Workspace
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            Sign In
          </Link>
          <Link
            href="/help"
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-indigo-800 transition-colors hover:bg-indigo-50"
          >
            Help &amp; Support
          </Link>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";

export default function SessionExpiredPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="cp-institutional-backdrop flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-slate-500" />
          Session Ended
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Your Session Has Expired
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          For your security, please sign in again with your institutional
          credentials to continue.
        </p>
        <div className="mt-6 border-t border-slate-100 pt-5">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-indigo-800 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-indigo-900"
          >
            Sign in again
          </Link>
        </div>
      </section>
    </main>
  );
}

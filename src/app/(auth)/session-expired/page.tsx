import Link from "next/link";

export default function SessionExpiredPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12"
    >
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
          Session Ended
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Your Session Has Expired
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          For your security, please sign in again with your institutional
          credentials to continue.
        </p>
        <div className="mt-6">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
          >
            Sign in again
          </Link>
        </div>
      </section>
    </main>
  );
}

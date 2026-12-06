import Link from "next/link";
import { ClipboardCheckIcon, PublicUtilityShell } from "@/presentation";

export default function TermsPage() {
  return (
    <PublicUtilityShell activeRoute="terms">
      <div className="space-y-6">
        <div className="space-y-2 border-b border-slate-200 pb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">
            <ClipboardCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
            <span>Campus Plus &middot; Institutional Governance</span>
          </span>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Terms of Institutional Governance &amp; Use
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            Operating terms for verified grievances, SLA accountability, immutable
            audit history, and authorized institutional portal use at R. C. Patel
            Institute of Technology, Shirpur.
          </p>
        </div>

        <div className="space-y-4">
          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              1. Verified Accountability (Non-Anonymous Reporting)
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              All grievances submitted through Campus Plus are attributed to a
              verified institutional account. Deliberate falsification of evidence,
              impersonation, or abuse of reporting channels is subject to campus
              disciplinary policy.
            </p>
          </section>

          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              2. Append-Only Audit Integrity
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Status transitions, assignments, department forwards, escalations,
              and administrative role/policy updates are appended to immutable audit
              trails. Records cannot be retroactively deleted or altered.
            </p>
          </section>

          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              3. Pre-Closure Verification, Disputes &amp; Closed Immutability
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Complainants may dispute a <em>Resolved</em> grievance within the
              active policy window configured by Institutional Management. Once a
              complaint reaches <em>Closed</em>, no further edits, notes, or uploads
              are permitted; recurring issues must be logged as linked recurrence
              complaints.
            </p>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-semibold">
          <Link href="/" className="text-slate-600 hover:text-indigo-900 hover:underline">
            &larr; Return to Campus Plus Home
          </Link>
          <Link href="/privacy" className="text-indigo-800 hover:underline">
            Institutional Privacy Policy &rarr;
          </Link>
        </div>
      </div>
    </PublicUtilityShell>
  );
}

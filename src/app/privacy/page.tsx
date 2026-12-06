import Link from "next/link";
import { PublicUtilityShell, ShieldCheckIcon } from "@/presentation";

export default function PrivacyPage() {
  return (
    <PublicUtilityShell activeRoute="privacy">
      <div className="space-y-6">
        <div className="space-y-2 border-b border-slate-200 pb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">
            <ShieldCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
            <span>Campus Plus &middot; Privacy &amp; Confidentiality</span>
          </span>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Institutional Privacy &amp; Data Isolation Policy
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
            How Campus Plus safeguards complainant identities, confidential staff
            notes, evidence attachments, and anonymized analytics.
          </p>
        </div>

        <div className="space-y-4">
          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              1. Database-Enforced Role &amp; Department Scoping
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Every grievance query and mutation runs with the authenticated user&apos;s
              verified identity context under PostgreSQL Row-Level Security (RLS)
              and SECURITY INVOKER procedures. Students view only their own filed
              grievances; Faculty access strictly assigned cases; HODs access only
              their department&apos;s queue.
            </p>
          </section>

          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              2. Redaction of Internal Handler Notes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Clarification notes marked <em>Internal handler note</em> and handler
              telemetry (internal escalations, assignee identifiers, internal SLA
              markers) are redacted server-side prior to serialization for Student
              APIs, UI timelines, and notification records.
            </p>
          </section>

          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              3. Private Attachment Storage &amp; Short-Lived Signed Links
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Supporting JPEG, PNG, and PDF files are stored in a strictly private
              Storage bucket after magic-byte content verification. Authorized
              viewers receive temporary 60-second signed download links generated on
              demand without exposing public bucket paths.
            </p>
          </section>

          <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-900">
              4. k-Anonymity Analytics Guardrails
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Aggregated dashboards and exported analytics suppress small cohort
              buckets below the institution&apos;s active k-anonymity threshold to
              prevent indirect re-identification of complainants or handlers.
            </p>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-semibold">
          <Link href="/" className="text-slate-600 hover:text-indigo-900 hover:underline">
            &larr; Return to Campus Plus Home
          </Link>
          <Link href="/terms" className="text-indigo-800 hover:underline">
            Terms of Institutional Governance &rarr;
          </Link>
        </div>
      </div>
    </PublicUtilityShell>
  );
}

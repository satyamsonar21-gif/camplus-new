import { PendingApprovalActions } from "@/modules/identity/presentation";

export default function PendingApprovalPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="cp-institutional-backdrop flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <section className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-8 shadow-lg">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-950">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-600" />
          Account Status Notice
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Access Pending Approval or Restricted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Your institutional session does not currently hold an active approved
          role assignment. Accounts awaiting administrative provisioning,
          suspended accounts, and deactivated accounts cannot access complaint
          or governance portals.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          If you recently signed in as faculty or staff, contact Institutional
          Management to complete your role assignment.
        </p>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <PendingApprovalActions />
        </div>
      </section>
    </main>
  );
}

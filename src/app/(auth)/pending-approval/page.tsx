import { PendingApprovalActions } from "@/modules/identity/presentation";

export default function PendingApprovalPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12"
    >
      <section className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
          Account Status Notice
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Access Pending Approval or Restricted
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your institutional session does not currently hold an active approved
          role assignment. Accounts awaiting administrative provisioning,
          suspended accounts, and deactivated accounts cannot access complaint
          or governance portals.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          If you recently signed in as faculty or staff, contact Institutional
          Management to complete your role assignment.
        </p>

        <div className="mt-6">
          <PendingApprovalActions />
        </div>
      </section>
    </main>
  );
}

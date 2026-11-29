import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementReportsPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const summary = await container.getScopedAnalyticsSummaryUseCase.execute(actor);

  return (
    <AnalyticsDashboardPanel
      summary={summary}
      heading="Institutional Aggregate Reports"
      subtitle="Anonymized institution-level reporting with k-anonymity suppression and export controls."
      canExport={true}
    />
  );
}

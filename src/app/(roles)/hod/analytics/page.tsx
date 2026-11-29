import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodAnalyticsPage() {
  const { actor, container } = await requireRoleAccess("HOD");
  const summary = await container.getScopedAnalyticsSummaryUseCase.execute(actor);

  return (
    <AnalyticsDashboardPanel
      summary={summary}
      heading="Department Analytics"
      subtitle="Aggregated departmental complaint performance with database-governed k-anonymity protection."
      canExport={true}
    />
  );
}

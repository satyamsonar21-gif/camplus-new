import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorAnalyticsPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const summary = await container.getScopedAnalyticsSummaryUseCase.execute(actor);

  return (
    <AnalyticsDashboardPanel
      summary={summary}
      heading="Institution Analytics"
      subtitle="Cross-departmental trend monitoring, escalation tracking, and CSV/JSON executive exports."
      canExport={true}
    />
  );
}

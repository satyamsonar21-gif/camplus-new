import { AnalyticsDashboardPanel } from "@/modules/analytics/presentation";
import {
  getCachedScopedAnalyticsSummary,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorReportsPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const summary = await getCachedScopedAnalyticsSummary(container, actor);

  return (
    <AnalyticsDashboardPanel
      summary={summary}
      heading="Director Executive Reports"
      subtitle="Export institution-wide k-anonymized complaint cohorts to CSV or JSON."
      canExport={true}
    />
  );
}

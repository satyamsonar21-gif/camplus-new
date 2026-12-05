import type { VerifiedIdentityContext } from "@/modules/identity";
import type { RequestContainerType } from "./role-guard";

export interface PersonalOverviewKpis {
  readonly totalCount: number;
  readonly openCount: number;
  readonly escalatedCount: number;
  readonly resolvedCount: number;
  readonly closedCount: number;
}

/**
 * Computes RLS-scoped personal complaint KPI counts for Student and Faculty
 * overview dashboards via listComplaintsUseCase, keeping aggregate institutional
 * analytics strictly restricted to HOD, Director, and Institutional Management.
 */
export async function getPersonalOverviewKpis(
  container: RequestContainerType,
  actor: VerifiedIdentityContext
): Promise<PersonalOverviewKpis> {
  const [allRes, escalatedRes, resolvedRes, closedRes] = await Promise.all([
    container.listComplaintsUseCase.execute(actor, {}, { page: 1, pageSize: 1 }),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Escalated" },
      { page: 1, pageSize: 1 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Resolved" },
      { page: 1, pageSize: 1 }
    ),
    container.listComplaintsUseCase.execute(
      actor,
      { status: "Closed" },
      { page: 1, pageSize: 1 }
    ),
  ]);

  const openCount = Math.max(
    0,
    allRes.totalCount - resolvedRes.totalCount - closedRes.totalCount
  );

  return {
    totalCount: allRes.totalCount,
    openCount,
    escalatedCount: escalatedRes.totalCount,
    resolvedCount: resolvedRes.totalCount,
    closedCount: closedRes.totalCount,
  };
}

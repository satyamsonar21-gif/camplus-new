import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import type { AnalyticsBucket } from "../domain";
import type { AnalyticsRepositoryPort } from "../application";

export class SupabaseAnalyticsRepository implements AnalyticsRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async fetchScopedRawSummary(): Promise<{
    readonly totalCount: number;
    readonly openCount: number;
    readonly escalatedCount: number;
    readonly resolvedCount: number;
    readonly closedCount: number;
    readonly byCategory: readonly AnalyticsBucket[];
  }> {
    // Runs strictly under caller's verified JWT + PostgreSQL RLS scope
    const { data, error } = await this.supabase
      .from("complaints")
      .select("status, category_id");

    if (error) throw mapSupabaseError(error, "Failed to load scoped analytics.");

    const rows = data ?? [];
    let openCount = 0;
    let escalatedCount = 0;
    let resolvedCount = 0;
    let closedCount = 0;
    const categoryCounts = new Map<string, number>();

    for (const row of rows) {
      if (row.status === "Escalated") escalatedCount += 1;
      if (row.status === "Resolved") {
        resolvedCount += 1;
      } else if (row.status === "Closed") {
        closedCount += 1;
      } else {
        openCount += 1;
      }
      categoryCounts.set(
        row.category_id,
        (categoryCounts.get(row.category_id) ?? 0) + 1
      );
    }

    const categoryIds = [...categoryCounts.keys()];
    let categoryNames = new Map<string, string>();
    if (categoryIds.length > 0) {
      const { data: cats, error: catErr } = await this.supabase
        .from("complaint_categories")
        .select("id, name")
        .in("id", categoryIds);
      if (catErr) throw mapSupabaseError(catErr);
      categoryNames = new Map((cats ?? []).map((c) => [c.id, c.name]));
    }

    const byCategory: AnalyticsBucket[] = categoryIds.map((catId) => ({
      key: catId,
      label: categoryNames.get(catId) ?? "Category",
      count: categoryCounts.get(catId) ?? 0,
    }));

    return {
      totalCount: rows.length,
      openCount,
      escalatedCount,
      resolvedCount,
      closedCount,
      byCategory,
    };
  }
}

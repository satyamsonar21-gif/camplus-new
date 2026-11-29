/**
 * Campus Plus — Analytics Domain Rules (FR-024, FR-026, FR-035, BR-023, OD-PRD-11)
 * Zero hardcoded k-anonymity thresholds; always supplied from DB analytics_policy_configs.
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import { DomainError } from "@/shared/domain";

export interface SuppressionResult {
  readonly value: number | null;
  readonly suppressed: boolean;
}

export interface AnalyticsBucket {
  readonly key: string;
  readonly label: string;
  readonly count: number;
}

export interface SuppressedAnalyticsBucket {
  readonly key: string;
  readonly label: string;
  readonly count: number | null;
  readonly suppressed: boolean;
}

export function applyKAnonymitySuppression(
  count: number,
  minGroupThreshold: number
): number | null {
  if (minGroupThreshold < 1) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Analytics k-anonymity threshold must be >= 1."
    );
  }
  return count > 0 && count < minGroupThreshold ? null : count;
}

export function evaluateKAnonymityBucket(
  count: number,
  minGroupThreshold: number
): SuppressionResult {
  const value = applyKAnonymitySuppression(count, minGroupThreshold);
  return {
    value,
    suppressed: value === null,
  };
}

export function suppressSmallBuckets(
  buckets: readonly AnalyticsBucket[],
  minGroupThreshold: number
): readonly SuppressedAnalyticsBucket[] {
  return buckets.map((bucket) => {
    const result = evaluateKAnonymityBucket(bucket.count, minGroupThreshold);
    return {
      key: bucket.key,
      label: bucket.label,
      count: result.value,
      suppressed: result.suppressed,
    };
  });
}

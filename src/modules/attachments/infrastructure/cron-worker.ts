/**
 * Campus Plus — Orphan & Expired Attachment Storage Cleanup Cron Worker (ADR-003, TRD Sec 9)
 * Purges expired pending_verification intents and their private Storage objects.
 */

import "server-only";
import { getStorageConfig } from "@/shared/infrastructure";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";

export interface StorageCleanupCronSummary {
  readonly expiredFoundCount: number;
  readonly cleanedCount: number;
}

export async function runExpiredAttachmentCleanup(
  nowIso: string = new Date().toISOString()
): Promise<StorageCleanupCronSummary> {
  const admin = createServiceRoleClient();
  const { bucketName } = getStorageConfig();

  const { data: expired, error } = await admin
    .from("complaint_attachments")
    .select("id, storage_bucket, storage_path")
    .eq("upload_status", "pending_verification")
    .lt("intent_expires_at", nowIso)
    .limit(100);

  if (error) {
    throw new Error("STORAGE_CLEANUP_ERROR: Failed to query expired attachment intents.");
  }

  let cleanedCount = 0;

  for (const item of expired ?? []) {
    const bucket = item.storage_bucket || bucketName;
    await admin.storage
      .from(bucket)
      .remove([item.storage_path])
      .catch(() => undefined);

    const { error: updErr } = await admin
      .from("complaint_attachments")
      .update({ upload_status: "rejected" })
      .eq("id", item.id);

    if (!updErr) {
      cleanedCount += 1;
    }
  }

  return {
    expiredFoundCount: (expired ?? []).length,
    cleanedCount,
  };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AllowedAttachmentMime } from "@/shared/domain";
import { mapSupabaseError, type Database } from "@/shared/infrastructure";
import { createServiceRoleClient } from "@/shared/infrastructure/supabase/service-role";
import type {
  AttachmentMetadataRecord,
  AttachmentRepositoryPort,
  AttachmentStoragePort,
} from "../application";
export { runExpiredAttachmentCleanup } from "./cron-worker";

export class SupabaseAttachmentRepository implements AttachmentRepositoryPort {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async countActiveOrPendingForComplaint(complaintId: string): Promise<number> {
    const { count, error } = await this.supabase
      .from("complaint_attachments")
      .select("id", { count: "exact", head: true })
      .eq("complaint_id", complaintId)
      .neq("upload_status", "rejected");

    if (error) throw mapSupabaseError(error);
    return count ?? 0;
  }

  async createPendingAttachmentRecord(input: {
    id: string;
    complaintId: string;
    uploadedBy: string;
    storageBucket: string;
    storagePath: string;
    originalFilename: string;
    declaredMimeType: AllowedAttachmentMime;
    byteSize: number;
    intentExpiresAtIso: string;
  }): Promise<void> {
    const { error } = await this.supabase.from("complaint_attachments").insert({
      id: input.id,
      complaint_id: input.complaintId,
      uploaded_by: input.uploadedBy,
      storage_bucket: input.storageBucket,
      storage_path: input.storagePath,
      original_filename: input.originalFilename,
      declared_mime_type: input.declaredMimeType,
      byte_size: input.byteSize,
      upload_status: "pending_verification",
      intent_expires_at: input.intentExpiresAtIso,
    });

    if (error) throw mapSupabaseError(error, "Failed to reserve attachment slot.");
  }

  async findAttachmentById(
    attachmentId: string
  ): Promise<AttachmentMetadataRecord | null> {
    const { data, error } = await this.supabase
      .from("complaint_attachments")
      .select(
        "id, complaint_id, uploaded_by, storage_bucket, storage_path, original_filename, declared_mime_type, byte_size, upload_status"
      )
      .eq("id", attachmentId)
      .maybeSingle();

    if (error) throw mapSupabaseError(error);
    if (!data) return null;

    return {
      id: data.id,
      complaintId: data.complaint_id,
      uploadedBy: data.uploaded_by,
      storageBucket: data.storage_bucket,
      storagePath: data.storage_path,
      originalFilename: data.original_filename,
      declaredMimeType: data.declared_mime_type,
      byteSize: data.byte_size,
      uploadStatus: data.upload_status,
    };
  }

  async markAttachmentVerified(input: {
    attachmentId: string;
    sniffedMimeType: AllowedAttachmentMime;
    sha256Checksum: string | null;
  }): Promise<void> {
    // Runs strictly server-side after magic-byte verification (ADR-003);
    // authenticated clients have zero UPDATE privilege on complaint_attachments.
    const admin = createServiceRoleClient();
    const { error } = await admin
      .from("complaint_attachments")
      .update({
        upload_status: "verified",
        sniffed_mime_type: input.sniffedMimeType,
        sha256_checksum: input.sha256Checksum,
        verified_at: new Date().toISOString(),
      })
      .eq("id", input.attachmentId)
      .eq("upload_status", "pending_verification");

    if (error) throw mapSupabaseError(error);
  }

  async markAttachmentRejected(attachmentId: string): Promise<void> {
    const admin = createServiceRoleClient();
    const { error } = await admin
      .from("complaint_attachments")
      .update({ upload_status: "rejected" })
      .eq("id", attachmentId)
      .eq("upload_status", "pending_verification");

    if (error) throw mapSupabaseError(error);
  }
}

/**
 * Isolated Private Storage Adapter (ADR-003).
 * Uses service-role ONLY for Storage bucket operations after user-scoped RLS authorization
 * has already succeeded in AttachmentRepositoryPort + ComplaintReadScopePort.
 */
export class SupabasePrivateStorageAdapter implements AttachmentStoragePort {
  constructor(public readonly bucketName: string) {}

  async createSignedUploadUrl(storagePath: string): Promise<string> {
    const admin = createServiceRoleClient();
    const { data, error } = await admin.storage
      .from(this.bucketName)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new Error("STORAGE_ERROR: Unable to issue signed upload URL.");
    }
    return data.signedUrl;
  }

  async readHeaderBytesAndSize(
    storagePath: string
  ): Promise<{ bytes: Uint8Array; actualByteSize: number } | null> {
    const admin = createServiceRoleClient();
    const { data, error } = await admin.storage
      .from(this.bucketName)
      .download(storagePath);

    if (error || !data) {
      return null;
    }

    const actualByteSize = data.size;
    const headerSlice = await data.slice(0, 2048).arrayBuffer();
    return {
      bytes: new Uint8Array(headerSlice),
      actualByteSize,
    };
  }

  async deleteObject(storagePath: string): Promise<void> {
    const admin = createServiceRoleClient();
    await admin.storage.from(this.bucketName).remove([storagePath]);
  }

  async createSignedDownloadUrl(
    storagePath: string,
    downloadFilename: string,
    ttlSeconds: number
  ): Promise<string> {
    const admin = createServiceRoleClient();
    const { data, error } = await admin.storage
      .from(this.bucketName)
      .createSignedUrl(storagePath, ttlSeconds, {
        download: downloadFilename,
      });

    if (error || !data) {
      throw new Error("STORAGE_ERROR: Unable to issue signed download URL.");
    }
    return data.signedUrl;
  }
}

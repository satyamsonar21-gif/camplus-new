import { z } from "zod";
import { ApplicationError } from "@/shared/application";
import {
  ATTACHMENT_LIMITS,
  isTerminalComplaintStatus,
  type AllowedAttachmentMime,
} from "@/shared/domain";
import {
  evaluateComplaintReadScope,
  type VerifiedIdentityContext,
} from "@/modules/identity";
import type { ComplaintReadScopePort } from "@/modules/complaints";
import {
  assertAttachmentMetadataValid,
  buildOpaqueStoragePath,
  sanitizeDisplayFilename,
  validateUploadedFileBytes,
} from "../domain";

export interface AttachmentUploadIntentResult {
  readonly attachmentId: string;
  readonly storagePath: string;
  readonly signedUploadUrl: string;
  readonly expiresAtIso: string;
  readonly expectedMime: AllowedAttachmentMime;
}

export interface AttachmentMetadataRecord {
  readonly id: string;
  readonly complaintId: string;
  readonly uploadedBy: string;
  readonly storageBucket: string;
  readonly storagePath: string;
  readonly originalFilename: string;
  readonly declaredMimeType: AllowedAttachmentMime;
  readonly byteSize: number;
  readonly uploadStatus: "pending_verification" | "verified" | "rejected";
}

export interface AttachmentRepositoryPort {
  countActiveOrPendingForComplaint(complaintId: string): Promise<number>;
  createPendingAttachmentRecord(input: {
    id: string;
    complaintId: string;
    uploadedBy: string;
    storageBucket: string;
    storagePath: string;
    originalFilename: string;
    declaredMimeType: AllowedAttachmentMime;
    byteSize: number;
    intentExpiresAtIso: string;
  }): Promise<void>;
  findAttachmentById(
    attachmentId: string
  ): Promise<AttachmentMetadataRecord | null>;
  markAttachmentVerified(input: {
    attachmentId: string;
    sniffedMimeType: AllowedAttachmentMime;
    sha256Checksum: string | null;
  }): Promise<void>;
  markAttachmentRejected(attachmentId: string): Promise<void>;
}

export interface AttachmentStoragePort {
  readonly bucketName: string;
  createSignedUploadUrl(storagePath: string): Promise<string>;
  readHeaderBytesAndSize(
    storagePath: string
  ): Promise<{ bytes: Uint8Array; actualByteSize: number } | null>;
  deleteObject(storagePath: string): Promise<void>;
  createSignedDownloadUrl(
    storagePath: string,
    downloadFilename: string,
    ttlSeconds: number
  ): Promise<string>;
}

export const createUploadIntentSchema = z.object({
  complaintId: z.string().uuid(),
  originalFilename: z.string().trim().min(1).max(200),
  declaredMimeType: z.enum(
    ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES as unknown as [
      AllowedAttachmentMime,
      ...AllowedAttachmentMime[],
    ]
  ),
  byteSize: z
    .number()
    .int()
    .min(1)
    .max(ATTACHMENT_LIMITS.MAX_SIZE_BYTES),
});

export class CreateAttachmentUploadIntentUseCase {
  constructor(
    private readonly attachmentRepo: AttachmentRepositoryPort,
    private readonly storage: AttachmentStoragePort,
    private readonly complaintScope: ComplaintReadScopePort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    rawInput: unknown
  ): Promise<AttachmentUploadIntentResult> {
    const input = createUploadIntentSchema.parse(rawInput);

    const complaint = await this.complaintScope.getComplaintScopeSubject(
      input.complaintId
    );
    if (!complaint) {
      throw new ApplicationError("NOT_FOUND", "Complaint not found.", 404);
    }

    if (actor.role !== "Student" || complaint.creatorId !== actor.userId) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Only the complaint owner may upload attachments.",
        403
      );
    }

    if (isTerminalComplaintStatus(complaint.status)) {
      throw new ApplicationError(
        "CONFLICT",
        "Closed complaints are immutable and cannot accept attachments.",
        409
      );
    }

    const existingCount =
      await this.attachmentRepo.countActiveOrPendingForComplaint(
        input.complaintId
      );
    const safeFilename = sanitizeDisplayFilename(input.originalFilename);
    const expectedMime = assertAttachmentMetadataValid({
      existingCount,
      byteSize: input.byteSize,
      declaredMime: input.declaredMimeType,
      originalFilename: safeFilename,
    });

    const attachmentId = crypto.randomUUID();
    const storagePath = buildOpaqueStoragePath(input.complaintId, attachmentId);
    const expiresAtIso = new Date(Date.now() + 5 * 60_000).toISOString();

    await this.attachmentRepo.createPendingAttachmentRecord({
      id: attachmentId,
      complaintId: input.complaintId,
      uploadedBy: actor.userId,
      storageBucket: this.storage.bucketName,
      storagePath,
      originalFilename: safeFilename,
      declaredMimeType: expectedMime,
      byteSize: input.byteSize,
      intentExpiresAtIso: expiresAtIso,
    });

    const signedUploadUrl =
      await this.storage.createSignedUploadUrl(storagePath);

    return {
      attachmentId,
      storagePath,
      signedUploadUrl,
      expiresAtIso,
      expectedMime,
    };
  }
}

export class VerifyAndFinalizeAttachmentUseCase {
  constructor(
    private readonly attachmentRepo: AttachmentRepositoryPort,
    private readonly storage: AttachmentStoragePort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    attachmentId: string,
    expectedComplaintId?: string
  ): Promise<{ attachmentId: string; verifiedMime: AllowedAttachmentMime }> {
    const record = await this.attachmentRepo.findAttachmentById(attachmentId);
    if (
      !record ||
      (expectedComplaintId !== undefined &&
        record.complaintId !== expectedComplaintId)
    ) {
      throw new ApplicationError("NOT_FOUND", "Attachment not found.", 404);
    }

    if (record.uploadedBy !== actor.userId) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Only the uploader may verify this attachment.",
        403
      );
    }

    if (record.uploadStatus !== "pending_verification") {
      throw new ApplicationError(
        "CONFLICT",
        "Attachment has already been processed.",
        409
      );
    }

    const uploaded = await this.storage.readHeaderBytesAndSize(
      record.storagePath
    );
    if (!uploaded) {
      await this.attachmentRepo.markAttachmentRejected(record.id);
      throw new ApplicationError(
        "UNPROCESSABLE_ENTITY",
        "Uploaded attachment object was not found in private storage.",
        422
      );
    }

    try {
      const verifiedMime = validateUploadedFileBytes({
        bytes: uploaded.bytes,
        declaredMime: record.declaredMimeType,
        actualByteSize: uploaded.actualByteSize,
      });

      await this.attachmentRepo.markAttachmentVerified({
        attachmentId: record.id,
        sniffedMimeType: verifiedMime,
        sha256Checksum: null,
      });

      return { attachmentId: record.id, verifiedMime };
    } catch (error) {
      await this.storage.deleteObject(record.storagePath).catch(() => undefined);
      await this.attachmentRepo.markAttachmentRejected(record.id);
      throw error;
    }
  }
}

export class GenerateSignedDownloadUrlUseCase {
  constructor(
    private readonly attachmentRepo: AttachmentRepositoryPort,
    private readonly storage: AttachmentStoragePort,
    private readonly complaintScope: ComplaintReadScopePort
  ) {}

  async execute(
    actor: VerifiedIdentityContext,
    attachmentId: string
  ): Promise<{ signedUrl: string; expiresInSeconds: number }> {
    if (actor.role === "Institutional Management") {
      throw new ApplicationError(
        "FORBIDDEN",
        "Attachment evidence downloads are restricted for this role.",
        403
      );
    }

    const record = await this.attachmentRepo.findAttachmentById(attachmentId);
    if (!record || record.uploadStatus !== "verified") {
      throw new ApplicationError("NOT_FOUND", "Attachment not found.", 404);
    }

    const complaint = await this.complaintScope.getComplaintScopeSubject(
      record.complaintId
    );
    if (
      !complaint ||
      !evaluateComplaintReadScope(actor, complaint)
    ) {
      throw new ApplicationError(
        "FORBIDDEN",
        "Not authorized to download this attachment.",
        403
      );
    }

    const ttlSeconds = 60;
    const signedUrl = await this.storage.createSignedDownloadUrl(
      record.storagePath,
      record.originalFilename,
      ttlSeconds
    );

    return { signedUrl, expiresInSeconds: ttlSeconds };
  }
}

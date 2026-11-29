/**
 * Campus Plus — Attachments Boundary
 * TRD Section 2.2:
 * - Owns: Upload authorization, metadata, signed access.
 * - Must NOT own: Public bucket exposure or trust in file extension alone.
 */

export const ATTACHMENTS_MODULE_INFO = {
  name: "attachments",
  phase: "09B-3",
  status: "deferred",
  description: "Upload authorization, metadata, signed access",
} as const;

export {
  detectMimeFromMagicBytes,
  assertAttachmentMetadataValid,
  validateUploadedFileBytes,
  sanitizeDisplayFilename,
  buildOpaqueStoragePath,
  assertExtensionMatchesMime,
  containsDangerousBinaryOrScriptHeader,
} from "./domain";
export {
  CreateAttachmentUploadIntentUseCase,
  VerifyAndFinalizeAttachmentUseCase,
  GenerateSignedDownloadUrlUseCase,
  createUploadIntentSchema,
} from "./application";
export type {
  AttachmentUploadIntentResult,
  AttachmentMetadataRecord,
  AttachmentRepositoryPort,
  AttachmentStoragePort,
} from "./application";

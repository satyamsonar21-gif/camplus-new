/**
 * Campus Plus — Attachments Pure Domain Validation & Magic-Byte Inspection
 * Grounded in PRD BR-012..015, FR-012..014, TRD Sec 9, ADR-003, TC-02, TC-11.
 * Zero Next.js, React, Supabase, Zod, or Node imports.
 */

import {
  ATTACHMENT_LIMITS,
  DomainError,
  type AllowedAttachmentMime,
} from "@/shared/domain";

const JPEG_MARKERS = new Set([
  0xe0, 0xe1, 0xe2, 0xe3, 0xdb, 0xdd, 0xee, 0xfe, 0xc0, 0xc2,
]);

const MIME_TO_EXTENSIONS: Record<AllowedAttachmentMime, readonly string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "application/pdf": [".pdf"],
};

export function sanitizeDisplayFilename(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName
    .replace(/[\x00-\x1f\x7f<>:"|?*]/g, "")
    .replace(/\.\./g, "")
    .trim()
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : "attachment";
}

export function buildOpaqueStoragePath(
  complaintId: string,
  attachmentId: string
): string {
  return `complaints/${complaintId}/${attachmentId}`;
}

export function assertExtensionMatchesMime(
  filename: string,
  declaredMime: AllowedAttachmentMime
): void {
  const lower = filename.trim().toLowerCase();
  const validExts = MIME_TO_EXTENSIONS[declaredMime];
  if (!validExts.some((ext) => lower.endsWith(ext))) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `File extension does not match declared MIME type "${declaredMime}".`
    );
  }
}

export function containsDangerousBinaryOrScriptHeader(
  bytes: Uint8Array
): boolean {
  // Reject PE/EXE ('MZ') and ELF ('\x7fELF') executables
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return true;
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x7f &&
    bytes[1] === 0x45 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x46
  ) {
    return true;
  }
  // Reject ZIP/DOCX/JAR ('PK\x03\x04')
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return true;
  }

  // Inspect initial ASCII slice for HTML/script polyglots
  const sliceLen = Math.min(bytes.length, 512);
  let text = "";
  for (let i = 0; i < sliceLen; i++) {
    const code = bytes[i]!;
    if (code >= 0x20 && code <= 0x7e) {
      text += String.fromCharCode(code).toLowerCase();
    }
  }
  return (
    text.includes("<script") ||
    text.includes("<!doctype html") ||
    text.includes("<html")
  );
}

/**
 * Pure TypeScript magic-byte signature validation (ADR-003, FR-013, BR-014).
 */
export function detectMimeFromMagicBytes(
  headerBytes: Uint8Array
): AllowedAttachmentMime | null {
  if (containsDangerousBinaryOrScriptHeader(headerBytes)) {
    return null;
  }

  // JPEG: FF D8 FF + valid marker byte
  if (
    headerBytes.length >= 4 &&
    headerBytes[0] === 0xff &&
    headerBytes[1] === 0xd8 &&
    headerBytes[2] === 0xff &&
    JPEG_MARKERS.has(headerBytes[3]!)
  ) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    headerBytes.length >= 8 &&
    headerBytes[0] === 0x89 &&
    headerBytes[1] === 0x50 &&
    headerBytes[2] === 0x4e &&
    headerBytes[3] === 0x47 &&
    headerBytes[4] === 0x0d &&
    headerBytes[5] === 0x0a &&
    headerBytes[6] === 0x1a &&
    headerBytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // PDF: %PDF-1. within initial 1024 bytes
  if (headerBytes.length >= 7) {
    const windowLimit = Math.min(headerBytes.length - 6, 1024);
    for (let offset = 0; offset <= windowLimit; offset++) {
      if (
        headerBytes[offset] === 0x25 &&
        headerBytes[offset + 1] === 0x50 &&
        headerBytes[offset + 2] === 0x44 &&
        headerBytes[offset + 3] === 0x46 &&
        headerBytes[offset + 4] === 0x2d &&
        headerBytes[offset + 5] === 0x31 &&
        headerBytes[offset + 6] === 0x2e
      ) {
        return "application/pdf";
      }
    }
  }

  return null;
}

export function assertAttachmentMetadataValid(input: {
  readonly existingCount: number;
  readonly byteSize: number;
  readonly declaredMime: string;
  readonly originalFilename?: string;
}): AllowedAttachmentMime {
  if (input.existingCount >= ATTACHMENT_LIMITS.MAX_COUNT) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `A complaint cannot have more than ${ATTACHMENT_LIMITS.MAX_COUNT} attachments.`
    );
  }
  if (input.byteSize < 1 || input.byteSize > ATTACHMENT_LIMITS.MAX_SIZE_BYTES) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Attachment size must be between 1 and ${ATTACHMENT_LIMITS.MAX_SIZE_BYTES} bytes.`
    );
  }
  if (
    !(ATTACHMENT_LIMITS.ALLOWED_MIME_TYPES as readonly string[]).includes(
      input.declaredMime
    )
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Only JPEG, PNG, and PDF attachments are permitted."
    );
  }
  const mime = input.declaredMime as AllowedAttachmentMime;
  if (input.originalFilename !== undefined) {
    assertExtensionMatchesMime(input.originalFilename, mime);
  }
  return mime;
}

export function validateUploadedFileBytes(input: {
  readonly bytes: Uint8Array;
  readonly declaredMime: AllowedAttachmentMime;
  readonly actualByteSize: number;
}): AllowedAttachmentMime {
  if (
    input.actualByteSize < 1 ||
    input.actualByteSize > ATTACHMENT_LIMITS.MAX_SIZE_BYTES
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      `Uploaded file size must be between 1 and ${ATTACHMENT_LIMITS.MAX_SIZE_BYTES} bytes.`
    );
  }
  const sniffed = detectMimeFromMagicBytes(input.bytes);
  if (!sniffed || sniffed !== input.declaredMime) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "File content signature does not match an allowed JPEG, PNG, or PDF attachment."
    );
  }
  return sniffed;
}

# ADR-003: Private Attachment Storage & Validation

- **Decision ID:** `OD-TRD-06`
- **Status:** **APPROVED**
- **Deciders:** Principal Full-Stack Systems Architect, Application Security Engineer, Product Owner
- **Date:** 2026-11-29
- **Consulted Specifications:** `Campus_Plus_PRD_v1.0.docx` (FR-012..014, BR-012..015), `Campus_Plus_TRD_v1.0.docx` (Sec 9, 15 `TC-02`/`TC-11`, 21)

---

## 1. Context & Problem Statement

Complaints may include up to **3 attachments**, each up to **5 MiB (5,242,880 bytes)**, strictly limited to **JPEG, PNG, and PDF**. Attachments must reside in private storage, resist MIME/extension spoofing and path traversal, respect Vercel's 4.5 MB serverless request-body limit for valid 5 MiB files, and only be downloadable via re-authorized short-lived signed URLs.

## 2. Binding Decision

1. **Private Bucket Configuration:**
   - Bucket ID: `complaint-attachments` (`STORAGE_BUCKET_ATTACHMENTS`), **`public = false`**.
   - Storage-level constraints: `file_size_limit = 5242880`, `allowed_mime_types = ['image/jpeg', 'image/png', 'application/pdf']`.
   - Restrictive `storage.objects` RLS policy denies direct `anon` and `authenticated` `SELECT`, `INSERT`, `UPDATE`, `DELETE` operations on `complaint-attachments`.
2. **Opaque Object Path Convention:**
   - Object key format: `complaints/<complaint_uuid>/<attachment_uuid>`
   - Zero user-supplied path segments, filenames, extensions, or identifiers are placed in object keys.
   - Sanitized display filename (`original_filename`) is stored strictly as metadata in `public.complaint_attachments`.
3. **Two-Phase Quarantined Upload & Server Magic-Byte Verification:**
   - **Step 1 (Intent Reservation):** Server checks complaint ownership/access, `status <> 'Closed'`, locks parent complaint row to enforce `(verified + active_pending) < 3`, validates declared MIME/extension/size (`1..5242880`), creates a `pending_verification` row with `intent_expires_at`, and mints a short-lived (`120s`) single-use signed upload URL.
   - **Step 2 (Direct Private Upload):** Client uploads directly to private Storage via the signed upload URL (avoiding Vercel's 4.5 MB body cap while preserving the 5 MiB limit).
   - **Step 3 (Server Magic-Byte Finalization):** Server reads leading object header bytes and verifies actual byte size (`1..5242880`) and magic-byte signature (`FF D8 FF` for JPEG, `89 50 4E 47 0D 0A 1A 0A` for PNG, `%PDF-1.` for PDF). Mismatches trigger immediate Storage deletion + DB rejection (`422`); verified files transition to `upload_status = 'verified'`.
   - **Orphan Cleanup:** Scheduled background worker deletes expired `pending_verification` records and orphaned Storage objects.
4. **Short-Lived Signed Download URLs (`TC-11`):**
   - `GET /api/attachments/{id}/signed-url` re-authenticates the user, re-verifies RBAC+ABAC read access on parent `complaint_id`, confirms `upload_status = 'verified'`, and generates a **60-second TTL (`60s`)** signed URL with download disposition headers and `Cache-Control: no-store, private`.
   - Signed URLs are never persisted in DB columns, audit logs, or notifications.

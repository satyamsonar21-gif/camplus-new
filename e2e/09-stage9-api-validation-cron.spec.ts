import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  CATS,
  DEPTS,
  FAKE_PNG_BYTES,
  HttpCookieClient,
  VALID_PNG_BYTES,
  getAccount,
  loadAccounts,
  loadEnv,
  readState,
  serviceRest,
  updateState,
} from "./helpers";

function getJsonCorrelationId(
  json: Record<string, unknown> | null
): string | undefined {
  if (!json) return undefined;
  const errObj = json.error as Record<string, unknown> | undefined;
  if (errObj && typeof errObj.correlationId === "string") {
    return errObj.correlationId;
  }
  return typeof json.correlationId === "string" ? json.correlationId : undefined;
}

test.describe("[Stage 9] API Validation, Attachment Security, Cache Headers & Cron", () => {
  test("Structured 400/422 validation errors with correlationId & zero stack traces", async () => {
    const bundle = loadAccounts();
    const state = readState();
    const student = getAccount(bundle, "studentA");
    const hodComp = getAccount(bundle, "hodComp");

    const stuApi = new HttpCookieClient("stage9-stu-val");
    expect(await stuApi.login(student.email, bundle.sharedPassword)).toBe(200);

    // 1) Missing Idempotency-Key
    const noIdemp = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Missing Idempotency Key Test",
        description: "Sufficient description length for complaint validation test.",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
      }),
    });
    expect([400, 422]).toContain(noIdemp.status);
    expect(getJsonCorrelationId(noIdemp.json)).toBeTruthy();
    expect(noIdemp.text).not.toMatch(/\n\s+at\s+/);

    // 2) Missing title
    const noTitle = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        description: "Sufficient description length without any title supplied.",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
      }),
    });
    expect([400, 422]).toContain(noTitle.status);
    expect(getJsonCorrelationId(noTitle.json)).toBeTruthy();

    // 3) Short description (< 20 chars)
    const shortDesc = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        title: "Short Description Validation",
        description: "Too short",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
      }),
    });
    expect([400, 422]).toContain(shortDesc.status);
    expect(getJsonCorrelationId(shortDesc.json)).toBeTruthy();

    // 4) Invalid UUID format
    const badUuid = await stuApi.req("/api/complaints/not-a-valid-uuid");
    expect([400, 422]).toContain(badUuid.status);
    expect(getJsonCorrelationId(badUuid.json)).toBeTruthy();

    // 5) Invalid category UUID (non-existent foreign key)
    const badCat = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        title: "Nonexistent Category Test Case",
        description: "Testing validation against non-existent category UUID reference.",
        categoryId: "00000000-0000-4000-8000-000000000099",
        departmentId: DEPTS.COMP,
      }),
    });
    expect([400, 404, 422]).toContain(badCat.status);
    expect(getJsonCorrelationId(badCat.json)).toBeTruthy();

    // 6) Missing mandatory transition/forward reason
    const hodApi = new HttpCookieClient("stage9-hod-reason");
    expect(await hodApi.login(hodComp.email, bundle.sharedPassword)).toBe(200);
    const missingReason = await hodApi.req(
      `/api/complaints/${state.unassignedCompId}/forwards`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toDepartmentId: DEPTS.IT,
          reason: "",
          expectedVersion: 1,
        }),
      }
    );
    expect([400, 422]).toContain(missingReason.status);
    expect(getJsonCorrelationId(missingReason.json)).toBeTruthy();

    // 7) Optional suggestedPriority omitted should default via policy (201), not HTTP 500
    const noSuggestedPriority = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        title: "[E2E-TEST] Default Policy Priority Check",
        description:
          "Valid complaint payload omitting optional suggestedPriority field.",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
      }),
    });
    expect(
      noSuggestedPriority.status,
      `POST /api/complaints without suggestedPriority returned ${noSuggestedPriority.status}: ${noSuggestedPriority.text}`
    ).toBe(201);
  });

  test("Attachment validation: spoofed fake.png -> 422 + Storage purge, >5 MiB -> 422, 4th file -> 422", async () => {
    const bundle = loadAccounts();
    const env = loadEnv();
    const student = getAccount(bundle, "studentA");

    const stuApi = new HttpCookieClient("stage9-attachments");
    expect(await stuApi.login(student.email, bundle.sharedPassword)).toBe(200);

    // Create a clean Submitted complaint (with omitted suggestedPriority) so re-runs always start at 0 attachments
    const seedRes = await stuApi.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        title: "[E2E-TEST] Attachment Validation Seed",
        description:
          "Clean open complaint seeded for attachment validation, spoof purge, and 3-file cap checks.",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
      }),
    });
    expect(
      seedRes.status,
      `Attachment seed complaint failed: ${seedRes.status} ${seedRes.text}`
    ).toBe(201);
    const targetId = String(seedRes.json?.id);

    // 1) Spoofed fake.png -> 422 + purged from Storage
    const fakeIntent = await stuApi.req(
      `/api/complaints/${targetId}/attachments/intent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalFilename: "fake.png",
          declaredMimeType: "image/png",
          byteSize: FAKE_PNG_BYTES.length,
        }),
      }
    );
    expect(fakeIntent.status).toBe(201);
    const fakePut = await fetch(String(fakeIntent.json?.signedUploadUrl), {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: FAKE_PNG_BYTES,
    });
    expect(fakePut.status).toBe(200);

    const fakeVerify = await stuApi.req(
      `/api/complaints/${targetId}/attachments/${String(fakeIntent.json?.attachmentId)}/verify`,
      { method: "POST" }
    );
    expect(fakeVerify.status).toBe(422);

    const bucket = env.STORAGE_BUCKET_ATTACHMENTS || "complaint-attachments";
    const listAfterFake = await serviceRest(`/storage/v1/object/list/${bucket}`, {
      method: "POST",
      body: JSON.stringify({ prefix: `complaints/${targetId}` }),
    });
    const fakeFilename = String(fakeIntent.json?.storagePath ?? "").split("/").pop();
    const objects = Array.isArray(listAfterFake.json) ? listAfterFake.json : [];
    expect(
      objects.some((o: { name?: string }) => o.name === fakeFilename)
    ).toBe(false);

    // 2) Oversized > 5 MiB (6000000 bytes) -> 422 (note: record exact status if 400 vs 422)
    const oversize = await stuApi.req(
      `/api/complaints/${targetId}/attachments/intent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalFilename: "oversize.png",
          declaredMimeType: "image/png",
          byteSize: 6000000,
        }),
      }
    );
    expect(oversize.status, `Oversize upload expected 422, got ${oversize.status}: ${oversize.text}`).toBe(422);

    // 3) Upload 3 valid PNG files, then 4th intent -> 422
    const addedPaths: string[] = [];
    for (let i = 1; i <= 3; i++) {
      const vi = await stuApi.req(
        `/api/complaints/${targetId}/attachments/intent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalFilename: `valid-${i}.png`,
            declaredMimeType: "image/png",
            byteSize: VALID_PNG_BYTES.length,
          }),
        }
      );
      expect(vi.status).toBe(201);
      addedPaths.push(String(vi.json?.storagePath));
      const putOk = await fetch(String(vi.json?.signedUploadUrl), {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: VALID_PNG_BYTES,
      });
      expect(putOk.status).toBe(200);
      const ver = await stuApi.req(
        `/api/complaints/${targetId}/attachments/${String(vi.json?.attachmentId)}/verify`,
        { method: "POST" }
      );
      expect(ver.status).toBe(200);
    }

    updateState((s) => {
      s.uploadedStoragePaths.push(...addedPaths);
    });

    const fourth = await stuApi.req(
      `/api/complaints/${targetId}/attachments/intent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalFilename: "fourth.png",
          declaredMimeType: "image/png",
          byteSize: VALID_PNG_BYTES.length,
        }),
      }
    );
    expect(fourth.status, `4th attachment expected 422, got ${fourth.status}: ${fourth.text}`).toBe(422);
  });

  test("Cache-Control: no-store, private on protected APIs & Cron bearer auth (401/401/200)", async () => {
    const bundle = loadAccounts();
    const env = loadEnv();
    const mgmt = getAccount(bundle, "management");

    const mgmtApi = new HttpCookieClient("stage9-cache");
    expect(await mgmtApi.login(mgmt.email, bundle.sharedPassword)).toBe(200);

    for (const ep of [
      "/api/complaints",
      "/api/notifications",
      "/api/analytics/summary",
      "/api/admin/audit-logs",
    ]) {
      const res = await mgmtApi.req(ep);
      expect(res.status, `GET ${ep}`).toBe(200);
      expect(res.cacheControl ?? "").toContain("no-store");
      expect(res.cacheControl ?? "").toContain("private");
    }

    const cronPaths = [
      "/api/internal/cron/escalations",
      "/api/internal/cron/notifications",
      "/api/internal/cron/storage-cleanup",
    ];
    for (const cp of cronPaths) {
      const noHdr = await fetch(`${BASE_URL}${cp}`);
      expect(noHdr.status).toBe(401);

      const badSecret = await fetch(`${BASE_URL}${cp}`, {
        headers: { Authorization: "Bearer wrong-cron-secret-xyz" },
      });
      expect(badSecret.status).toBe(401);

      const validSecret = await fetch(`${BASE_URL}${cp}`, {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      });
      expect(validSecret.status).toBe(200);
      const parsed = await validSecret.json();
      expect(parsed).toBeTruthy();
    }
  });
});

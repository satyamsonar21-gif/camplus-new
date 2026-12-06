import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  CATS,
  DEPTS,
  HttpCookieClient,
  VALID_PNG_BYTES,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  saveScreenshot,
  uiLogin,
  updateState,
} from "./helpers";

test.describe("[Stage 4 Part A] Student Submission, Attachment, Idempotency & Notifications", () => {
  test("Submit complaint with live categories/depts, Idempotency-Key replay, real PNG upload + signed download & mark notification read", async ({
    page,
  }, testInfo) => {
    const bundle = loadAccounts();
    const studentA = getAccount(bundle, "studentA");
    const budget = attachErrorBudget(page, "stage4-student-submit");

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, studentA.email, bundle.sharedPassword);

    await page.goto(`${BASE_URL}/student/submit`, { waitUntil: "networkidle" });
    const catSelect = page.getByLabel(/^Category$/i);
    const deptSelect = page.getByLabel(/^Target Department$/i);
    await expect(catSelect).toContainText("Lab & Infrastructure");
    await expect(deptSelect).toContainText("Computer Engineering");

    await catSelect.selectOption(CATS.LAB_INFRA);
    await expect(deptSelect).toHaveValue(DEPTS.COMP);

    const title = "[E2E-TEST] Room 204 Projector AV Failure";
    const description =
      "Classroom projector in Room 204 blinks red LED and fails HDMI sync during CS301 lectures.";

    await page.getByLabel(/Complaint Subject \/ Title/i).fill(title);
    await page.getByLabel(/Detailed Description/i).fill(description);
    await saveScreenshot(page, "stage4-student-submit-filled.png");

    let capturedIdempKey = "";
    let capturedBody = "";
    page.on("request", (req) => {
      if (
        req.url().endsWith("/api/complaints") &&
        req.method() === "POST"
      ) {
        capturedIdempKey = req.headers()["idempotency-key"] ?? "";
        capturedBody = req.postData() ?? "";
      }
    });

    const submitPromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/complaints") && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: /^Submit Complaint$/i }).click();
    const submitResp = await submitPromise;
    expect(submitResp.status()).toBe(201);
    const created = (await submitResp.json()) as {
      id: string;
      trackingRef: string;
      status: string;
    };
    expect(created.id).toBeTruthy();
    expect(created.trackingRef).toMatch(/^CMP-/);
    expect(created.status).toBe("Submitted");

    // Step: Idempotency-Key replay via API returns exact same ID with no duplicate
    const apiClient = new HttpCookieClient("stage4-idemp");
    expect(await apiClient.login(studentA.email, bundle.sharedPassword)).toBe(200);
    const replayRes = await apiClient.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": capturedIdempKey,
      },
      body: capturedBody,
    });
    expect(replayRes.status).toBe(200);
    expect(replayRes.json?.id).toBe(created.id);
    expect(replayRes.json?.replayed).toBe(true);

    // Upload real PNG via AttachmentUploader UI
    const tmpPngPath = testInfo.outputPath("evidence-projector.png");
    fs.mkdirSync(path.dirname(tmpPngPath), { recursive: true });
    fs.writeFileSync(tmpPngPath, VALID_PNG_BYTES);

    const intentPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${created.id}/attachments/intent`) &&
        r.request().method() === "POST"
    );
    const verifyPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${created.id}/attachments/`) &&
        r.url().endsWith("/verify") &&
        r.request().method() === "POST"
    );

    await page.locator('input[type="file"]').setInputFiles(tmpPngPath);
    const intentResp = await intentPromise;
    expect(intentResp.status()).toBe(201);
    const intentJson = (await intentResp.json()) as {
      attachmentId: string;
      storagePath: string;
    };
    const verifyResp = await verifyPromise;
    expect(verifyResp.status()).toBe(200);

    // Navigate to complaint detail and verify badge + signed URL byte parity
    await page.getByRole("link", { name: new RegExp(created.trackingRef) }).click();
    await page.waitForURL(`**/student/complaints/${created.id}`);
    await expect(page.locator("main")).toContainText("Submitted");
    await expect(page.locator("main")).toContainText("evidence-projector.png");
    await saveScreenshot(page, "stage4-student-detail.png");

    const signedRes = await apiClient.req(
      `/api/attachments/${intentJson.attachmentId}/signed-url`
    );
    expect(signedRes.status).toBe(200);
    const signedUrl = String(signedRes.json?.signedUrl ?? "");
    expect(signedUrl).toContain("token=");
    const downloadRes = await fetch(signedUrl);
    expect(downloadRes.status).toBe(200);
    const downloadedBuf = Buffer.from(await downloadRes.arrayBuffer());
    expect(Buffer.compare(downloadedBuf, VALID_PNG_BYTES)).toBe(0);

    // Notifications inbox: mark read
    await page.goto(`${BASE_URL}/student/notifications`, {
      waitUntil: "networkidle",
    });
    const markReadBtn = page.getByRole("button", { name: /^Mark read$/i }).first();
    await expect(markReadBtn).toBeVisible();
    const patchPromise = page.waitForResponse(
      (r) => r.url().endsWith("/api/notifications") && r.request().method() === "PATCH"
    );
    await markReadBtn.click();
    expect((await patchPromise).status()).toBe(200);

    // Seed two isolated setup complaints via real API for Stage 11 negative tests:
    // 1) unassigned COMP complaint, 2) IT department complaint
    const comp2Res = await apiClient.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `e2e-unassigned-${crypto.randomUUID()}`,
      },
      body: JSON.stringify({
        title: "[E2E-TEST] Unassigned COMP Isolation Probe",
        description:
          "Test case verifying unassigned faculty cannot mutate unassigned department complaint.",
        categoryId: CATS.LAB_INFRA,
        departmentId: DEPTS.COMP,
        suggestedPriority: "Medium",
      }),
    });
    expect(comp2Res.status, `comp2Res failed: ${comp2Res.text}`).toBe(201);

    const itRes = await apiClient.req("/api/complaints", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `e2e-it-scope-${crypto.randomUUID()}`,
      },
      body: JSON.stringify({
        title: "[E2E-TEST] IT Department Scope Isolation Probe",
        description:
          "Test case verifying COMP HOD cannot view or mutate an IT department complaint.",
        categoryId: CATS.LIB_IT,
        departmentId: DEPTS.IT,
        suggestedPriority: "Medium",
      }),
    });
    expect(itRes.status, `itRes failed: ${itRes.text}`).toBe(201);

    updateState((s) => {
      s.complaint1Id = created.id;
      s.trackingRef1 = created.trackingRef;
      s.attachment1Id = intentJson.attachmentId;
      s.unassignedCompId = String(comp2Res.json?.id);
      s.unassignedCompRef = String(comp2Res.json?.trackingRef);
      s.itComplaintId = String(itRes.json?.id);
      s.itComplaintRef = String(itRes.json?.trackingRef);
      s.uploadedStoragePaths.push(intentJson.storagePath);
      s.evidence.stage4PartA = {
        complaint1Id: created.id,
        trackingRef1: created.trackingRef,
        attachment1Id: intentJson.attachmentId,
        unassignedCompId: comp2Res.json?.id,
        itComplaintId: itRes.json?.id,
      };
    });

    budget.assertClean();
  });
});

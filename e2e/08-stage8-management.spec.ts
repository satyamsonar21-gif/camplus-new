import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  HttpCookieClient,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  saveScreenshot,
  uiLogin,
} from "./helpers";

test.describe("[Stage 8] Institutional Management Governance Portal", () => {
  test("Management hub, reference-data, role directory, audit-logs & reports render + export cleanly", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const mgmt = getAccount(bundle, "management");
    const budget = attachErrorBudget(page, "stage8-management");

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, mgmt.email, bundle.sharedPassword);

    // 1) /management governance hub
    await expect(page.locator("h1")).toContainText(
      "Institutional Governance Overview"
    );
    await saveScreenshot(page, "stage8-management-hub.png");

    // 2) /management/reference-data
    await page.goto(`${BASE_URL}/management/reference-data`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("main")).toContainText("Computer Engineering");
    await expect(page.locator("main")).toContainText("COMP");
    await page.getByRole("tab", { name: /Categories/i }).click();
    await expect(page.locator("main")).toContainText("Lab & Infrastructure");
    await page.getByRole("tab", { name: /Institutional Policies/i }).click();
    await expect(page.locator("main")).toContainText(/Analytics|Policy/i);
    await saveScreenshot(page, "stage8-management-reference-data.png");

    // 3) /management/roles
    await page.goto(`${BASE_URL}/management/roles`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("h1")).toContainText(
      "Role Provisioning & Account Governance"
    );
    await expect(page.locator("main")).toContainText("e2e-student-a@campusplus.test");
    await saveScreenshot(page, "stage8-management-roles.png");

    // 4) /management/audit-logs
    await page.goto(`${BASE_URL}/management/audit-logs`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("main")).toContainText("user_role_assignments");
    await saveScreenshot(page, "stage8-management-audit-logs.png");

    // 5) /management/reports + analytics export
    await page.goto(`${BASE_URL}/management/reports`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("main")).toContainText(/Suppressed \(< 5\)/i);
    await saveScreenshot(page, "stage8-management-reports.png");

    const mgmtApi = new HttpCookieClient("stage8-mgmt-export");
    expect(await mgmtApi.login(mgmt.email, bundle.sharedPassword)).toBe(200);
    expect((await mgmtApi.req("/api/analytics/summary")).status).toBe(200);
    expect((await mgmtApi.req("/api/analytics/export?format=csv")).status).toBe(
      200
    );
    expect((await mgmtApi.req("/api/analytics/export?format=json")).status).toBe(
      200
    );

    budget.assertClean();
  });
});

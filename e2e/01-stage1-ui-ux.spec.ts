import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  assertNoOverflowAndBrokenImages,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  saveScreenshot,
  uiLogin,
} from "./helpers";

test.describe("[Stage 1] UI/UX — Landmarks, Buttons, Forms, Modals & Navigation", () => {
  test("Landing page landmarks, anchor links, skip link & sign-in CTAs", async ({
    page,
  }) => {
    const budget = attachErrorBudget(page, "stage1-landing");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });

    await expect(page.locator('a[href="#main-content"]')).toBeAttached();
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("nav").first()).toBeVisible();
    await expect(page.locator("main#main-content")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();

    for (const hash of ["#how-it-works", "#workspaces", "#security"]) {
      const link = page.locator(`header a[href="${hash}"]`).first();
      await expect(link).toBeVisible();
      await link.click();
      await expect(page.locator(hash)).toBeVisible();
    }

    await assertNoOverflowAndBrokenImages(page, "stage1-landing");
    await saveScreenshot(page, "stage1-landing-desktop.png");

    await page.locator('header a[href="/login"]').first().click();
    await page.waitForURL("**/login");
    await expect(page.locator("h1")).toContainText("Institutional Sign In");
    budget.assertClean();
  });

  test("Public auth pages, empty form validation & password visibility toggle", async ({
    page,
  }) => {
    const budget = attachErrorBudget(page, "stage1-auth-pages");

    await page.goto(`${BASE_URL}/pending-approval`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Access Pending Approval");
    await assertNoOverflowAndBrokenImages(page, "stage1-pending");

    await page.goto(`${BASE_URL}/session-expired`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText("Your Session Has Expired");
    await page.getByRole("link", { name: /Sign in again/i }).click();
    await page.waitForURL("**/login");

    // Empty login submit must show accessible inline alert without stack traces
    await page.locator('button[type="submit"]').click();
    const alert = page.locator('[role="alert"][aria-live="assertive"]').first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/enter both your institutional email/i);
    const alertText = await alert.innerText();
    expect(alertText).not.toMatch(/Error:|postgres|stack|supabase/i);

    // Password toggle button switches type and aria-pressed
    const pwInput = page.locator('input[name="password"]');
    const showBtn = page.getByRole("button", { name: "Show password" });
    await expect(pwInput).toHaveAttribute("type", "password");
    await expect(showBtn).toHaveAttribute("aria-pressed", "false");
    await showBtn.click();
    await expect(pwInput).toHaveAttribute("type", "text");
    const hideBtn = page.getByRole("button", { name: "Hide password" });
    await expect(hideBtn).toHaveAttribute("aria-pressed", "true");
    await hideBtn.click();
    await expect(pwInput).toHaveAttribute("type", "password");

    await saveScreenshot(page, "stage1-login-desktop.png");
    budget.assertClean();
  });

  test("Student sidebar links & submit form client validation", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const student = getAccount(bundle, "studentA");
    const budget = attachErrorBudget(page, "stage1-student-ui");

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, student.email, bundle.sharedPassword);

    await expect(page.locator("aside nav")).toBeVisible();
    await page.locator('aside a[href="/student/submit"]').click();
    await page.waitForURL("**/student/submit");
    await expect(page.locator("h1")).toContainText(/Submit/i);

    // Trigger inline validation without leaving test records
    await page.locator('button[type="submit"]').click();
    const errAlert = page.locator('[role="alert"][aria-live="assertive"]').first();
    await expect(errAlert).toBeVisible();
    await expect(errAlert).toContainText(/Title must be at least 5 characters/i);

    await page.locator('aside a[href="/student/complaints"]').click();
    await page.waitForURL("**/student/complaints");
    await page.locator('aside a[href="/student/notifications"]').click();
    await page.waitForURL("**/student/notifications");

    budget.assertClean();
  });

  test("HOD notification popover Escape close + Management tabs & ConfirmDialog Escape", async ({
    browser,
  }) => {
    const bundle = loadAccounts();

    // 1) HOD notifications header popover & Escape key
    const hodCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const hodPage = await hodCtx.newPage();
    const hodBudget = attachErrorBudget(hodPage, "stage1-hod-popover");
    const hod = getAccount(bundle, "hodComp");
    await uiLogin(hodPage, hod.email, bundle.sharedPassword);

    const notifBtn = hodPage.getByRole("button", { name: /Notifications/i });
    await notifBtn.click();
    const popover = hodPage.locator("#header-notification-popover");
    await expect(popover).toBeVisible();
    await hodPage.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    hodBudget.assertClean();
    await hodCtx.close();

    // 2) Management ReferenceData tabs & ConfirmDialog Escape
    const mgmtCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const mgmtPage = await mgmtCtx.newPage();
    const mgmtBudget = attachErrorBudget(mgmtPage, "stage1-mgmt-controls");
    const mgmt = getAccount(bundle, "management");
    await uiLogin(mgmtPage, mgmt.email, bundle.sharedPassword);

    await mgmtPage.locator('aside a[href="/management/reference-data"]').click();
    await mgmtPage.waitForURL("**/management/reference-data");
    const tabs = mgmtPage.locator('[role="tab"]');
    await expect(tabs).toHaveCount(3);
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await tabs.nth(2).click();
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await tabs.nth(0).click();
    await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");

    await mgmtPage.locator('aside a[href="/management/roles"]').click();
    await mgmtPage.waitForURL("**/management/roles");
    await mgmtPage.getByRole("button", { name: /^Set suspended$/i }).first().click();
    const dialog = mgmtPage.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();
    await mgmtPage.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    mgmtBudget.assertClean();
    await mgmtCtx.close();
  });
});

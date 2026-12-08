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

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

test.describe("[Stage 2] Responsive Design — Mobile, Tablet & Desktop", () => {
  test("Public routes (/ and /login) across 390x844, 768x1024, 1440x900", async ({
    page,
  }) => {
    const budget = attachErrorBudget(page, "stage2-public-responsive");

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
      await assertNoOverflowAndBrokenImages(page, `landing-${vp.name}`);
      await saveScreenshot(page, `responsive-landing-${vp.name}.png`);

      await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
      await assertNoOverflowAndBrokenImages(page, `login-${vp.name}`);
      if (vp.name === "desktop") {
        await expect(page.locator("main#main-content")).toBeVisible();
        await expect(page.getByLabel("Email Address")).toBeVisible();
      }
      await saveScreenshot(page, `responsive-login-${vp.name}.png`);
    }

    budget.assertClean();
  });

  test("Student routes (/student, /student/submit) + mobile drawer behavior", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const student = getAccount(bundle, "studentA");
    const budget = attachErrorBudget(page, "stage2-student-responsive");

    await uiLogin(page, student.email, bundle.sharedPassword);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      await page.goto(`${BASE_URL}/student`, { waitUntil: "networkidle" });
      await assertNoOverflowAndBrokenImages(page, `student-${vp.name}`);
      if (vp.name === "mobile") {
        const menuBtn = page.getByRole("button", {
          name: /Toggle navigation menu/i,
        });
        await expect(menuBtn).toBeVisible();
        await menuBtn.click();
        const drawer = page.locator("#mobile-role-drawer");
        await expect(drawer).toBeVisible();
        await saveScreenshot(page, `responsive-student-drawer-${vp.name}.png`);
        await page.keyboard.press("Escape");
        await expect(drawer).toBeHidden();
      } else if (vp.name === "desktop") {
        const asideBox = await page.locator("aside").first().boundingBox();
        expect(asideBox?.width).toBeGreaterThanOrEqual(250);
      }
      await saveScreenshot(page, `responsive-student-${vp.name}.png`);

      await page.goto(`${BASE_URL}/student/submit`, {
        waitUntil: "networkidle",
      });
      await assertNoOverflowAndBrokenImages(page, `student-submit-${vp.name}`);
      await saveScreenshot(page, `responsive-student-submit-${vp.name}.png`);
    }

    budget.assertClean();
  });

  test("Supervisor & Management portals (/hod, /management) across all 3 viewports", async ({
    browser,
  }) => {
    const bundle = loadAccounts();

    // HOD
    const hodCtx = await browser.newContext();
    const hodPage = await hodCtx.newPage();
    const hodBudget = attachErrorBudget(hodPage, "stage2-hod-responsive");
    const hod = getAccount(bundle, "hodComp");
    await uiLogin(hodPage, hod.email, bundle.sharedPassword);
    for (const vp of VIEWPORTS) {
      await hodPage.setViewportSize({ width: vp.width, height: vp.height });
      await hodPage.goto(`${BASE_URL}/hod`, { waitUntil: "networkidle" });
      await assertNoOverflowAndBrokenImages(hodPage, `hod-${vp.name}`);
      await saveScreenshot(hodPage, `responsive-hod-${vp.name}.png`);
    }
    hodBudget.assertClean();
    await hodCtx.close();

    // Management
    const mgmtCtx = await browser.newContext();
    const mgmtPage = await mgmtCtx.newPage();
    const mgmtBudget = attachErrorBudget(mgmtPage, "stage2-mgmt-responsive");
    const mgmt = getAccount(bundle, "management");
    await uiLogin(mgmtPage, mgmt.email, bundle.sharedPassword);
    for (const vp of VIEWPORTS) {
      await mgmtPage.setViewportSize({ width: vp.width, height: vp.height });
      await mgmtPage.goto(`${BASE_URL}/management`, {
        waitUntil: "networkidle",
      });
      await assertNoOverflowAndBrokenImages(mgmtPage, `management-${vp.name}`);
      await saveScreenshot(mgmtPage, `responsive-management-${vp.name}.png`);
    }
    mgmtBudget.assertClean();
    await mgmtCtx.close();
  });
});

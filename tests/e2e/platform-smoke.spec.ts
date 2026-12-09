import { expect, test } from "@playwright/test";

test("public catalog has no prices and keeps the teacher identity", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("أتقن الإنجليزية");
  await expect(page.getByText("دخول بكود التفعيل").first()).toBeVisible();
  await expect(page.getByText(/جنيه|ج\.م/)).toHaveCount(0);

  await page.goto("/courses");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("اختر كورسك");
  await expect(page.getByText(/جنيه|ج\.م/)).toHaveCount(0);
});

test("student can sign in and reach the dashboard", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("البريد الإلكتروني").fill("student@elmestar.app");
  await page.getByLabel("كلمة المرور").fill("elmestar123");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText(/أهلاً|يلا نكمل/).first()).toBeVisible();
});

test("primary controls meet the 44px touch target floor", async ({ page }) => {
  await page.goto("/");
  const undersized = await page.evaluate(() => {
    const selector = "button, [role=tab], input, select, textarea";
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          rect.width > 0 &&
          rect.height > 0 &&
          !element.hasAttribute("disabled") &&
          (rect.width < 44 || rect.height < 44)
        );
      })
      .map((element) => ({
        label:
          element.getAttribute("aria-label") ||
          element.textContent?.trim().replace(/\s+/g, " ").slice(0, 60) ||
          element.tagName,
        width: Math.round(element.getBoundingClientRect().width),
        height: Math.round(element.getBoundingClientRect().height),
      }));
  });

  expect(undersized).toEqual([]);
});

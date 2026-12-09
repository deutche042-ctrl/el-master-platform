import { expect, test } from "@playwright/test";

const teacherName = "\u0627\u0644\u0645\u0633\u062a\u0631";
const egyptianPound = "\u062c\u0646\u064a\u0647";
const poundShort = "\u062c.\u0645";

test("public catalog has no prices and keeps the teacher identity", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("img", { name: teacherName }).first()).toBeVisible();

  const homeText = await page.locator("body").innerText();
  expect(homeText).not.toContain(egyptianPound);
  expect(homeText).not.toContain(poundShort);

  await page.goto("/courses");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const coursesText = await page.locator("body").innerText();
  expect(coursesText).not.toContain(egyptianPound);
  expect(coursesText).not.toContain(poundShort);
});

test("student can sign in and reach the dashboard", async ({ page }) => {
  await page.goto("/auth");
  await page.locator('input[name="email"]').fill("student@elmestar.app");
  await page.locator('input[name="password"]').fill("elmestar123");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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

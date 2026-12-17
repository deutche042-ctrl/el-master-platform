import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("mobile primary controls meet the 44px target floor", async ({ page }) => {
  await page.goto("/courses");
  await page.getByRole("heading", { level: 1 }).waitFor();

  for (let y = 0; y < 5000; y += 500) {
    await page.evaluate((offset) => window.scrollTo(0, offset), y);
    await page.waitForTimeout(150);
  }

  const undersized = await page.evaluate(() => {
    const selector =
      'button:not([role="switch"]), a[href="/"], a[href="/courses"], a[href^="/courses/"]';
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return (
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

test("every aria-describedby on AuthPage points to an existing element", async ({
  page,
}) => {
  await page.goto("/auth");
  await page.getByRole("tab", { name: /حساب جديد/ }).click();

  const missingRefs = await page.evaluate(() => {
    const elements = [
      ...document.querySelectorAll<HTMLElement>("[aria-describedby]"),
    ];
    return elements.flatMap((el) =>
      (el.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter(Boolean)
        .filter((id) => !document.getElementById(id)),
    );
  });

  expect(missingRefs).toEqual([]);
});

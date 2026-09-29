import { expect, test } from "@playwright/test";
import { E2E_ENV } from "./env";

test("shell works on a tablet: compact menu, touch-size controls, no horizontal scroll", async ({
  page,
}) => {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill("owner@e2e.test");
  await page.locator('input[name="password"]').fill(E2E_ENV.E2E_OWNER_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);
  const width = page.viewportSize()!.width;
  if (width < 1024) {
    await page.getByText("Menyja").first().click();
    await expect(page.getByRole("link", { name: "Biblioteka e imazheve" }).first()).toBeVisible();
  }
  await page.goto("/sq/media");
  const scroll = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(scroll).toBeLessThanOrEqual(0);
  const small = await page
    .locator("button, a[href]")
    .evaluateAll(
      (els) =>
        els.filter(
          (e) =>
            (e as HTMLElement).offsetParent !== null &&
            e.getBoundingClientRect().height > 0 &&
            e.getBoundingClientRect().height < 20,
        ).length,
    );
  expect(small).toBeLessThan(5);
});

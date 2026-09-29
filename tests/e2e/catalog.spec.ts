import { expect, test } from "@playwright/test";
import { E2E_ENV } from "./env";

test("sales browses the catalog prototype and switches variants", async ({ page }) => {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill("sales@e2e.test");
  await page.locator('input[name="password"]').fill(E2E_ENV.E2E_SALES_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);

  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /Astana Sofa/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/sq\/catalog\/sofa\/astana-sofa$/);
  await expect(page.getByRole("heading", { name: "Astana Sofa" })).toBeVisible();

  await expect(page.getByText("30288")).toBeVisible();
  await page.getByRole("button", { name: "Kolltuk" }).click();
  await expect(page.getByText("30290")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kolltuk" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.goto("/sq/catalog/sofa/does-not-exist");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Astana Sofa");
});

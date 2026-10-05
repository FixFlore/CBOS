import { expect, test, type Page } from "@playwright/test";
import { E2E_ENV } from "./env";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);
}

test("sales browses the sofa catalog, switches size and sees leather = 2 × fabric", async ({
  page,
}) => {
  await signIn(page, "sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await page.goto("/sq/catalog/sofa");
  await expect(page.getByRole("link", { name: /Astana.*Seti 4\+3\+1: 3180,00\s€/ })).toBeVisible();
  await page
    .getByRole("link", { name: /^Astana/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/sq\/catalog\/sofa\/astana-\d+$/);
  await expect(page.getByRole("heading", { name: "Astana", level: 1 })).toBeVisible();

  const aside = page.locator("aside").last();
  await expect(aside.getByText("Kodi: 30288")).toBeVisible();
  await aside.getByRole("button", { name: /^Kolltuk/ }).click();
  await expect(aside.getByText("Kodi: 30290")).toBeVisible();

  await expect(aside.getByText(/^3180,00\s€/)).toBeVisible();
  await aside.getByRole("button", { name: "Lëkurë", exact: true }).click();
  await aside.getByRole("list").getByRole("button").first().click();
  await expect(aside.getByText(/^6360,00\s€/)).toBeVisible();

  // Sales cannot change prices.
  await expect(page.getByRole("link", { name: "Ndrysho çmimet" })).toHaveCount(0);
  await page.goto(page.url() + "/prices");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("Çmimet");
});

test("owner changes a piece price; the new price shows and history is kept", async ({ page }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto("/sq/catalog/sofa");
  await page.getByRole("link", { name: /Noah Seti 3\+3\+1: 2680/ }).click();
  await page.getByRole("link", { name: "Ndrysho çmimet" }).click();
  await expect(page).toHaveURL(/\/prices$/);

  const armchair = page.locator("section", { hasText: "Kodi 10214" });
  await expect(armchair.getByText(/Shtof: 580,00\s€ · Lëkurë: 1160,00\s€/)).toBeVisible();
  await armchair.getByRole("textbox").fill("abc");
  await armchair.getByRole("button", { name: "Ruaj" }).click();
  await expect(page.locator("main [role=alert]")).toContainText("çmim të vlefshëm");

  await page.locator("section", { hasText: "Kodi 10214" }).getByRole("textbox").fill("620");
  await page
    .locator("section", { hasText: "Kodi 10214" })
    .getByRole("button", { name: "Ruaj" })
    .click();
  await expect(page.getByRole("status")).toContainText("u ruajt");
  const updated = page.locator("section", { hasText: "Kodi 10214" });
  await expect(updated.getByText(/Shtof: 620,00\s€ · Lëkurë: 1240,00\s€/)).toBeVisible();
  await expect(updated.getByText("Historia e çmimeve (2)")).toBeVisible();
});

test("owner sets a sofa's cover photo with one click; sales don't see the button", async ({
  page,
}) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Astana/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Bëje kopertinë/ }).click();
  await expect(page.getByRole("status")).toContainText("Kopertina u ruajt.");
  await expect(page.getByText("★ Kopertina", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kopertina automatike" }).click();
  await expect(page.getByRole("button", { name: /Bëje kopertinë/ })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, "sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Astana/ })
    .first()
    .click();
  await expect(page.getByRole("button", { name: /Bëje kopertinë/ })).toHaveCount(0);
});

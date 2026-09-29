import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { E2E_ENV } from "./env";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);
}

test("owner imports a folder from the review page; it completes in the background", async ({
  page,
}) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto("/sq/media/review");
  await page.locator('input[name="rootPath"]').fill(path.resolve("data/e2e-library"));
  await page.getByRole("button", { name: "Fillo importin" }).click();
  await expect(page).toHaveURL(/\/sq\/media\/review\?ok=import_started/);
  // The newest run appears first and ends up completed (page auto-refreshes while running).
  await expect(page.getByText("Përfunduar").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Një import po vazhdon")).toHaveCount(0);

  await page.locator('input[name="rootPath"]').fill("C:/definitely/not/here");
  await page.getByRole("button", { name: "Fillo importin" }).click();
  await expect(page.locator("main [role=alert]")).toHaveText(
    "Dosja nuk u gjet ose nuk mund të importohet.",
  );
});

test("owner tags an image; tags filter and search the library", async ({ page }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto("/sq/media/2");
  await page.locator('input[name="tags"]').fill("Divan, sallon");
  await page
    .locator("form", { has: page.locator('input[name="tags"]') })
    .getByRole("button")
    .click();
  await expect(page.getByRole("link", { name: "divan", exact: true })).toBeVisible();

  await page.goto("/sq/media");
  const chip = page.getByRole("navigation", { name: "Filtro sipas etiketës" }).getByRole("link", {
    name: /sallon/,
  });
  await chip.click();
  await expect(page.getByText("1 imazhe")).toBeVisible();

  await page.goto("/sq/media?q=DIVAN");
  await expect(page.getByText("1 imazhe")).toBeVisible();
});

test("only owners can download originals", async ({ page }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto("/sq/media/1");
  await expect(page.getByRole("link", { name: "Shkarko origjinalin" })).toBeVisible();
  const owner = await page.evaluate(async () => {
    const r = await fetch("/api/media/1/original");
    const buf = await r.arrayBuffer();
    return {
      status: r.status,
      disposition: r.headers.get("content-disposition"),
      cache: r.headers.get("cache-control"),
      jpeg: new Uint8Array(buf).slice(0, 3).join(","),
    };
  });
  expect(owner.status).toBe(200);
  expect(owner.disposition).toContain('attachment; filename="25252.jpg"');
  expect(owner.cache).toBe("private, no-store");
  expect(owner.jpeg).toBe("255,216,255");

  await page.getByRole("button", { name: "Dil" }).first().click();
  await signIn(page, "sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await page.goto("/sq/media/2");
  await expect(page.getByRole("link", { name: "Shkarko origjinalin" })).toHaveCount(0);
  const status = await page.evaluate(async () => (await fetch("/api/media/1/original")).status);
  expect(status).toBe(403);
});

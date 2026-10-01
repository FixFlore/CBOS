import { expect, test } from "@playwright/test";
import { E2E_ENV } from "./env";

test("sales adds a client, builds a draft offer with a leather set and a discount", async ({
  page,
}) => {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill("sales@e2e.test");
  await page.locator('input[name="password"]').fill(E2E_ENV.E2E_SALES_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);

  await page.getByRole("link", { name: "Ofertat" }).first().click();
  await page.getByRole("link", { name: "Ofertë e re" }).click();

  // A new client from the offer screen is preselected afterwards.
  const clientForm = page.locator("form", { hasText: "Shto klientin" });
  await clientForm.locator('input[name="name"]').fill("Klient E2E");
  await clientForm.locator('input[name="phone"]').fill("044 111 222");
  await clientForm.locator('input[name="floor"]').fill("10 / ka lift");
  await clientForm.getByRole("button", { name: "Shto klientin" }).click();
  await expect(page).toHaveURL(/\/offers\/new\?client=\d+/);
  await page.getByRole("button", { name: "Krijo ofertën" }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+(\?|$)/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Klient E2E");

  const add = page.locator("form", { hasText: "Shto në ofertë" }).first();
  const value = await add
    .locator("select[name=sellableId] option", { hasText: "Noah — Seti 3+3+1" })
    .first()
    .getAttribute("value");
  await add.locator("select[name=sellableId]").selectOption(value!);
  await add.locator('input[name="material"][value="leather"]').check();
  await add.locator('input[name="discount"]').fill("10");
  await add.locator('input[name="groupLabel"]').fill("Dhoma e ndenjes");
  await add.getByRole("button", { name: "Shto në ofertë" }).click();

  const row = page.locator("tbody tr", { hasText: "Noah — Seti 3+3+1" });
  await expect(row).toContainText(/5360,00\s€/); // leather = 2 × 2680
  await expect(row).toContainText(/4824,00\s€/); // − 10 %
  await expect(page.getByText(/zbritja mbi 5\s%/)).toBeVisible();
  await expect(page.locator("dd", { hasText: /^3376,80\s€$/ })).toBeVisible(); // 70 % advance

  // From the catalog page straight into the draft: the whole set with the chosen material.
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Astana/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Shto tërë setin/ }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?ok=saved/);
  await expect(page.locator("tbody tr", { hasText: "Astana — Seti 4+3+1" })).toContainText(
    /3180,00\s€/,
  );
  await expect(page.locator("tbody tr", { hasText: "Astana — Seti 4+3+1" })).toContainText(
    /\*Shtof .+ — /, // the chosen swatch: "collection — colour"
  );

  // Printable offer: the current layout, always DRAFT until approval and sending exist.
  await page.getByRole("link", { name: "Shiko / printo PDF" }).click();
  await expect(page).toHaveURL(/\/sq\/offer-print\/\d+$/);
  await expect(page.getByText(/nuk është ofertë e vlefshme/)).toBeVisible();
  await expect(page.getByText("810690372")).toBeVisible();
  await expect(page.getByText(/Vlera për pagesë: 8004,00\s€/)).toBeVisible();
  await expect(page.getByText("(Nënshkrimi)")).toHaveCount(0);

  await page.goto("/sq/offers");
  await expect(page.locator("tbody tr", { hasText: "Klient E2E" })).toContainText(/8004,00\s€/);
});

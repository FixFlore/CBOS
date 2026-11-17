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

  // New offer: search finds nobody → "+ Klient i ri" (short form, more fields on demand).
  await page.getByRole("link", { name: "Ofertat" }).first().click();
  await page.getByRole("link", { name: "Ofertë e re" }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/cart$/);
  await page.getByRole("searchbox").fill("Klient E2E");
  await expect(page.getByText("Asnjë klient me këtë kërkim.")).toBeVisible();
  await page.getByRole("button", { name: "+ Klient i ri" }).click();
  await page.locator('input[name="name"]').fill("Klient E2E");
  await page.locator('input[name="phone"]').fill("044 111 222");
  await page.getByText("Më shumë fusha").click();
  await page.locator('input[name="floor"]').fill("10 / ka lift");
  await page.getByRole("button", { name: "Bëj ofertën" }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?cart=done/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Klient E2E");

  // "+ Shto produkt": the catalog now adds straight into this draft.
  await page.getByRole("link", { name: "+ Shto produkt nga katalogu" }).click();
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Noah Seti/ })
    .first()
    .click();
  const panel = page.locator("aside").last();
  await expect(panel.locator("select[name=offerId]")).not.toHaveValue("cart");
  await panel.getByRole("button", { name: "Lëkurë", exact: true }).click();
  await panel.getByRole("list").getByRole("button").first().click(); // a leather swatch
  await panel.getByRole("button", { name: /Shto tërë setin/ }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?ok=saved/);

  // Discount and group are set on the line.
  const row = page.locator("tbody tr", { hasText: "Noah — Seti 3+3+1" });
  await expect(row).toContainText(/5360,00\s€/); // leather = 2 × 2680
  await row.getByText("Ndrysho", { exact: true }).click();
  await row.locator('input[name="discount"]').fill("10");
  await row.locator('input[name="groupLabel"]').fill("Dhoma e ndenjes");
  await row.getByRole("button", { name: /Ruaj/ }).click();
  await expect(row).toContainText(/4824,00\s€/); // − 10 %
  await expect(page.getByText(/zbritja mbi 5\s%/)).toBeVisible();
  await expect(page.locator("dd", { hasText: /^3376,80\s€$/ })).toBeVisible(); // 70 % advance

  // From the catalog page straight into the draft: the whole set with the chosen material.
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Astana/ })
    .first()
    .click();
  await expect(page.locator("select[name=offerId]")).not.toHaveValue("cart"); // still this draft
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
  // The company of this install (e2e: the BOLD OS sample company, ADR-035), not Ciao Berto.
  await expect(page.getByText("Demo Living Sh.p.k").first()).toBeVisible();
  await expect(page.getByRole("img", { name: "Demo Living" })).toBeVisible();
  await expect(page.getByText("810690372")).toHaveCount(0);
  await expect(page.getByText(/Vlera për pagesë: 8004,00\s€/)).toBeVisible();
  await expect(page.getByText("(Nënshkrimi)")).toHaveCount(0);

  await page.goto("/sq/offers");
  await expect(page.locator("tbody tr", { hasText: "Klient E2E" })).toContainText(/8004,00\s€/);
});

test("sales collects products in the cart and makes one offer for a new client", async ({
  page,
}) => {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill("sales@e2e.test");
  await page.locator('input[name="password"]').fill(E2E_ENV.E2E_SALES_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);

  // Noah: whole set into the cart; then the 3-seat sofa twice.
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Noah Seti/ })
    .first()
    .click();
  const panel = page.locator("aside").last();
  await panel.locator("select[name=offerId]").selectOption("cart");
  await panel.getByRole("button", { name: /Shto tërë setin/ }).click();
  await expect(panel.getByRole("status")).toContainText("u shtua në shportë");
  await panel.getByRole("button", { name: /^Divan 3-vendësh/ }).click();
  await panel.getByRole("button", { name: "Shto në ofertë" }).click();
  await panel.getByRole("button", { name: "Shto në ofertë" }).click();
  await expect(page.getByRole("link", { name: /Shporta\s*3/ }).first()).toBeAttached();

  await panel.getByRole("link", { name: /Shiko shportën/ }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/cart$/);
  await expect(page.getByText("Noah — Seti 3+3+1")).toBeVisible();
  await expect(page.locator("li", { hasText: "Noah — Divan 3-vendësh" })).toContainText("2");
  await page.getByRole("button", { name: "+ Klient i ri" }).click();
  await page.locator('input[name="name"]').fill("Klient Shporta");
  await page.getByRole("button", { name: "Bëj ofertën" }).click();

  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?cart=done/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Klient Shporta");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody tr", { hasText: "Noah — Divan 3-vendësh" })).toContainText(
    /2100,00\s€/, // 2 × 1050
  );
  await page.goto("/sq/offers/cart");
  await expect(page.getByText(/Shporta është bosh/)).toBeVisible();
});

test("sales configures a door step by step and makes an offer from the cart", async ({ page }) => {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill("sales@e2e.test");
  await page.locator('input[name="password"]').fill(E2E_ENV.E2E_SALES_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/sq$/);

  await page.goto("/sq/catalog/door");
  await page.getByRole("link", { name: /^RIGA/ }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Dera RIGA" })).toBeVisible();
  const panel = page.locator("main");
  await expect(panel.getByText(/^440,00\s€$/).first()).toBeVisible();

  // One step open at a time. 110 cm wide (+40 €: over 100 cm), visible hinges (−3 × 20 €) → 420 €.
  await page.getByRole("button", { name: /^Përmasat/ }).click();
  await page.getByRole("radio", { name: "110", exact: true }).click();
  await page.getByRole("button", { name: /^Menteshat/ }).click();
  await page.getByRole("radio", { name: /Mentesha të dukshme/ }).click();
  await expect(panel.getByText(/^420,00\s€$/).first()).toBeVisible();
  // Handles are sold separately, as their own offer line; none is picked here.
  await page.getByRole("button", { name: /^Doreza dhe brava/ }).click();
  await expect(panel.getByText(/Doreza shitet veç/)).toBeVisible();

  await panel.getByRole("button", { name: "Shto në ofertë" }).click();
  await panel.getByRole("link", { name: /Shiko shportën/ }).click();
  await page.getByRole("button", { name: "+ Klient i ri" }).click();
  await page.locator('input[name="name"]').fill("Klient Dyer");
  await page.getByRole("button", { name: "Bëj ofertën" }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?cart=done/);
  const row = page.locator("tbody tr", { hasText: "Derë RIGA" });
  await expect(row).toContainText(/420,00\s€/);
  await expect(row).toContainText("Menteshat: Mentesha të dukshme (−60,00");
  await expect(row).toContainText("Madhësia: 110 × 200 cm (+40,00");
});

test("approval, send, client accepts: number, locked offer and a clean PDF", async ({ page }) => {
  const signIn = async (email: string, password: string) => {
    await page.context().clearCookies();
    await page.goto("/sq/login");
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/sq$/);
  };
  // Sales: an offer with 10 % discount needs the owner's approval.
  await signIn("sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await page.goto("/sq/offers/cart");
  await page.getByRole("button", { name: "+ Klient i ri" }).click();
  await page.locator('input[name="name"]').fill("Klient Miratimi");
  await page.getByRole("button", { name: "Bëj ofertën" }).click();
  await page.getByRole("link", { name: "+ Shto produkt nga katalogu" }).click();
  await page.goto("/sq/catalog/sofa");
  await page
    .getByRole("link", { name: /^Noah Seti/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Shto tërë setin/ }).click();
  await expect(page).toHaveURL(/\/sq\/offers\/\d+\?ok=saved/);
  const line = page.locator("tbody tr", { hasText: "Noah — Seti 3+3+1" });
  await line.getByText("Ndrysho", { exact: true }).click();
  await line.locator('input[name="discount"]').fill("10");
  await line.getByRole("button", { name: /Ruaj/ }).click();
  await expect(page.getByRole("button", { name: "Dërgo ofertën te klienti" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dërgo për miratim" }).click();
  await expect(page.getByText("Në pritje të miratimit të pronarit")).toBeVisible();
  const offerUrl = page.url().replace(/\?.*$/, "");

  // Owner approves exactly this content.
  await signIn("owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.goto(offerUrl);
  await page.getByRole("button", { name: "Mirato", exact: true }).click();
  await expect(page.getByText("Miratuar nga pronari ✓")).toBeVisible();

  // Sales sends: number, locked, client accepts.
  await signIn("sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await page.goto(offerUrl);
  await page.getByRole("button", { name: "Dërgo ofertën te klienti" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/OF-\d{4}-\d{4}/);
  await expect(page.getByRole("button", { name: "Shto në ofertë" })).toHaveCount(0);
  await page.getByRole("button", { name: "Klienti pranoi" }).click();
  await expect(page.locator("header").getByText("Pranuar")).toBeVisible();

  // Sales records a first payment (ADR-032); the offer shows in Financat with its balance.
  const payForm = page.locator("form", { hasText: "Regjistro pagesën" });
  await payForm.locator('input[name="amount"]').fill("100");
  await payForm.getByRole("button", { name: "Regjistro pagesën" }).click();
  await expect(page.locator(`ol [aria-current="step"]`)).toHaveText("Pjesërisht"); // the steps bar
  await page.goto("/sq/finance?f=open");
  await expect(page.getByRole("link", { name: /OF-\d{4}-\d{4}/ }).first()).toBeVisible();
  await page.goto(offerUrl);

  // The printed offer is the final document: no DRAFT, with signature lines.
  await page.getByRole("link", { name: "Shiko / printo PDF" }).click();
  await expect(page.getByText(/nuk është ofertë e vlefshme/)).toHaveCount(0);
  await expect(page.getByText(/OF-\d{4}-\d{4}/).first()).toBeVisible();
  await expect(page.getByText("Blerësi:")).toBeVisible();
});

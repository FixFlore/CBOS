import { expect, test, type Page } from "@playwright/test";
import { E2E_ENV } from "./env";

// Runs after foundation.spec.ts in the same isolated environment (serial, one worker).
const NEW_USER = { name: "Drita Sales", email: "drita@e2e.test", password: "drita-initial-pass-1" };
const NEW_PASSWORD = "drita-changed-pass-2";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sq/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Dil" }).first().click();
  await expect(page).toHaveURL(/\/sq\/login/);
}

test("owner creates a sales user; duplicates are rejected; own account cannot be deactivated", async ({
  page,
}) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await page.getByRole("link", { name: "Përdoruesit" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Përdoruesit");

  const form = page.locator("form", {
    has: page.getByRole("button", { name: "Shto përdoruesin" }),
  });
  await form.locator('input[name="name"]').fill(NEW_USER.name);
  await form.locator('input[name="email"]').fill(NEW_USER.email);
  await form.locator('select[name="role"]').selectOption("sales");
  await form.locator('input[name="password"]').fill(NEW_USER.password);
  await form.getByRole("button").click();
  await expect(page.getByRole("status")).toHaveText("Përdoruesi u shtua.");
  await expect(page.getByText(NEW_USER.email)).toBeVisible();

  await form.locator('input[name="name"]').fill("Someone Else");
  await form.locator('input[name="email"]').fill("DRITA@e2e.test");
  await form.locator('input[name="password"]').fill("another-password-12");
  await form.getByRole("button").click();
  await expect(page.locator("main [role=alert]")).toHaveText("Ky email përdoret tashmë.");

  // The owner's own card offers no deactivate button.
  const ownCard = page.locator("li", { hasText: "owner@e2e.test" });
  await expect(ownCard.getByRole("button", { name: "Çaktivizo" })).toHaveCount(0);
  await signOut(page);
});

test("sales user has no user management and changes their own password", async ({ page }) => {
  await signIn(page, NEW_USER.email, NEW_USER.password);
  await expect(page).toHaveURL(/\/sq$/);
  await expect(page.getByRole("link", { name: "Përdoruesit" })).toHaveCount(0);
  expect((await page.goto("/sq/users"))?.status()).toBe(404);

  await page.goto("/sq/account");
  await expect(page.getByText(NEW_USER.email)).toBeVisible();
  const fill = async (current: string, next: string, repeat: string) => {
    await page.locator('input[name="currentPassword"]').fill(current);
    await page.locator('input[name="newPassword"]').fill(next);
    await page.locator('input[name="repeatPassword"]').fill(repeat);
    await page.getByRole("button", { name: "Ndrysho fjalëkalimin" }).click();
  };
  await fill("wrong-current-pass-1", NEW_PASSWORD, NEW_PASSWORD);
  await expect(page.locator("main [role=alert]")).toHaveText("Fjalëkalimi aktual është i pasaktë.");
  await fill(NEW_USER.password, NEW_PASSWORD, "something-else-123");
  await expect(page.locator("main [role=alert]")).toHaveText("Fjalëkalimet e reja nuk përputhen.");
  await fill(NEW_USER.password, NEW_PASSWORD, NEW_PASSWORD);

  // All sessions end; sign in again with the new password.
  await expect(page).toHaveURL(/\/sq\/login\?changed=1$/);
  await expect(page.getByRole("status")).toContainText("Fjalëkalimi u ndryshua");
  await page.goto("/sq");
  await expect(page).toHaveURL(/\/sq\/login$/);
  await signIn(page, NEW_USER.email, NEW_USER.password);
  await expect(page.locator("form [role=alert]")).toBeVisible();
  await signIn(page, NEW_USER.email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/sq$/);
});

test("owner deactivates the sales user, who can then no longer sign in", async ({ page }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await expect(page).toHaveURL(/\/sq$/); // let the sign-in finish before navigating
  await page.goto("/sq/users");
  const card = page.locator("li", { hasText: NEW_USER.email });
  await card.getByRole("button", { name: "Çaktivizo" }).click();
  await expect(page.getByRole("status")).toContainText("Ndryshimi u ruajt");
  await expect(page.locator("li", { hasText: NEW_USER.email }).getByText("Joaktiv")).toBeVisible();
  await signOut(page);

  await signIn(page, NEW_USER.email, NEW_PASSWORD);
  await expect(page.locator("form [role=alert]")).toHaveText("Email ose fjalëkalim i pasaktë.");
});

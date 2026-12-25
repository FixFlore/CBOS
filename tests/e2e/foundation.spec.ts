import { expect, test, type Page } from "@playwright/test";
import { E2E_ENV } from "./env";

async function signIn(page: Page, email: string, password: string, locale = "sq") {
  await page.goto(`/${locale}/login`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
}

function collectCspViolations(page: Page) {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (load|execute|apply)/i.test(m.text()))
      violations.push(m.text());
  });
  return violations;
}

test("application starts and reports healthy database and invariants", async ({ request }) => {
  const r = await request.get("/api/health");
  expect(r.status()).toBe(200);
  expect(await r.json()).toEqual({ status: "ok", database: "ok", invariants: "ok" });
});

test("security headers and per-request CSP nonce", async ({ request }) => {
  const a = await request.get("/sq/login");
  const b = await request.get("/sq/login");
  const csp = a.headers()["content-security-policy"]!;
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).not.toContain("unsafe-eval");
  expect(csp).not.toBe(b.headers()["content-security-policy"]); // fresh nonce per request
  expect(a.headers()["x-content-type-options"]).toBe("nosniff");
  expect(a.headers()["referrer-policy"]).toBe("no-referrer");
  expect(a.headers()["x-frame-options"]).toBe("DENY");
  expect(a.headers()["x-powered-by"]).toBeUndefined();
});

test("unauthenticated visitors are redirected to login; APIs return 401", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sq\/login$/);
  await page.goto("/sq/media");
  await expect(page).toHaveURL(/\/sq\/login$/);
  const api = await request.get("/api/media/1/thumb");
  expect(api.status()).toBe(401);
  expect(await api.json()).toEqual({
    error: { code: "unauthenticated", message: "Authentication required" },
  });
});

test("wrong credentials show one generic message", async ({ page }) => {
  await signIn(page, "owner@e2e.test", "definitely-wrong-password");
  await expect(page.locator("form [role=alert]")).toHaveText("Email ose fjalëkalim i pasaktë.");
  await signIn(page, "nobody@e2e.test", "definitely-wrong-password");
  await expect(page.locator("form [role=alert]")).toHaveText("Email ose fjalëkalim i pasaktë.");
});

test("owner signs in with a hardened session cookie, sees the library and reviews an image", async ({
  page,
  context,
}) => {
  const violations = collectCspViolations(page);
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await expect(page).toHaveURL(/\/sq$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mirë se erdhët");
  // The film really plays (muted autoplay, served without the locale redirect).
  await expect
    .poll(() => page.locator("main video").evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0);

  const cookie = (await context.cookies()).find((c) => c.name === "__Host-bertoos_session")!;
  expect(cookie).toBeDefined();
  expect(cookie.httpOnly).toBe(true);
  expect(cookie.secure).toBe(true);
  expect(cookie.sameSite).toBe("Lax");
  expect(cookie.path).toBe("/");

  await page.getByRole("link", { name: "Biblioteka e imazheve" }).first().click();
  await expect(page.getByText("5 imazhe")).toBeVisible();
  // Thumbnails really render in the browser (authenticated rendition route)…
  const firstImg = page.locator("main img").first();
  await expect(firstImg).toBeVisible();
  await expect
    .poll(() => firstImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  // …and are served as private, sniff-safe WebP renditions (fetched with the browser's own cookies).
  const thumb = await page.evaluate(async () => {
    const r = await fetch("/api/media/1/thumb");
    return {
      status: r.status,
      type: r.headers.get("content-type"),
      cache: r.headers.get("cache-control"),
      nosniff: r.headers.get("x-content-type-options"),
    };
  });
  expect(thumb).toEqual({
    status: 200,
    type: "image/webp",
    cache: "private, max-age=300",
    nosniff: "nosniff",
  });

  // Open the image that carries GPS data and mark it post-ready.
  await page.goto("/sq/media/1");
  await expect(
    page.getByText("Ky imazh përmban të dhëna vendndodhjeje (GPS)", { exact: false }),
  ).toBeVisible();
  await page.locator('select[name="usageStatus"]').selectOption("post_ready");
  await page.getByRole("button", { name: "Ruaj" }).first().click();
  await expect(page.locator('select[name="usageStatus"]')).toHaveValue("post_ready");

  await page.goto("/sq/media/review");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rishikimi");
  await expect(page.getByRole("button", { name: "Mbaji të dyja" }).first()).toBeVisible();
  expect(violations).toEqual([]);
});

test("sales users see the library but not the review area or location data", async ({ page }) => {
  await signIn(page, "sales@e2e.test", E2E_ENV.E2E_SALES_PASSWORD);
  await expect(page).toHaveURL(/\/sq$/);
  await expect(page.getByRole("link", { name: "Rishikimi" })).toHaveCount(0);
  const review = await page.goto("/sq/media/review");
  expect(review?.status()).toBe(404);
  await page.goto("/sq/media/1");
  await expect(page.getByText(/GPS/)).toHaveCount(0);
  await expect(page.locator('select[name="usageStatus"]')).toHaveCount(0);
});

test("a click anywhere on the home film opens the catalog", async ({ page }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await expect(page).toHaveURL(/\/sq$/);
  await page.locator("main").click({ position: { x: 30, y: 30 } });
  await expect(page).toHaveURL(/\/sq\/catalog$/);
});

test("the home film continues after the catalog and starts over at sign-in", async ({ page }) => {
  const film = page.locator("main video");
  const time = () => film.evaluate((v: HTMLVideoElement) => v.currentTime);
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await expect(page.locator(".welcome-write")).toHaveCount(1);
  await film.evaluate((v: HTMLVideoElement) => void (v.currentTime = 20));
  await expect.poll(time).toBeGreaterThan(20.5);
  await page.locator("main").click({ position: { x: 30, y: 30 } });
  await expect(page).toHaveURL(/\/sq\/catalog$/);
  await page.getByRole("link", { name: "Ballina" }).first().click();
  await expect(page).toHaveURL(/\/sq$/);
  await expect.poll(time).toBeGreaterThan(20);
  await expect(page.locator(".welcome-write, .menu-in")).toHaveCount(0);

  await page.getByRole("button", { name: "Dil" }).first().click();
  await expect(page).toHaveURL(/\/sq\/login$/);
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD);
  await expect(page.locator(".welcome-write")).toHaveCount(1);
  await expect.poll(time).toBeLessThan(10);
});

test("language switch and sign out", async ({ page, context }) => {
  await signIn(page, "owner@e2e.test", E2E_ENV.E2E_OWNER_PASSWORD, "en");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome");
  await page.getByRole("button", { name: "Sign out" }).first().click();
  await expect(page).toHaveURL(/\/en\/login$/);
  expect(
    (await context.cookies()).find((c) => c.name === "__Host-bertoos_session"),
  ).toBeUndefined();
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en\/login$/);
});

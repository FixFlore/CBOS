import { defineConfig, devices } from "@playwright/test";
import { E2E_ENV, E2E_PORT } from "./tests/e2e/env";

// End-to-end tests run against a production build on 127.0.0.1 with an isolated data directory.
// The isolated environment is prepared BEFORE Playwright starts (npm run test:e2e), because
// Playwright launches the web server before any global setup.
// (In production BertoOS runs behind the local Caddy HTTPS proxy; 127.0.0.1 is a secure context
// for browsers, so Secure/__Host- cookies work here too.)
const env = { ...E2E_ENV };
for (const [k, v] of Object.entries(env)) process.env[k] ??= v;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: `http://127.0.0.1:${E2E_PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "tablet", use: { ...devices["Galaxy Tab S4"] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    command: `npx next start --hostname 127.0.0.1 --port ${E2E_PORT}`,
    url: `http://127.0.0.1:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  },
});

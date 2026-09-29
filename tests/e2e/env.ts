// Shared, NON-secret settings for the isolated end-to-end environment (test values only).
export const E2E_ENV = {
  DATA_DIR: "data/e2e",
  APP_SECRET: "e2e-app-secret-e2e-app-secret-e2e-app-secret",
  LOG_LEVEL: "warn",
  E2E_OWNER_PASSWORD: "owner-e2e-password-1",
  E2E_SALES_PASSWORD: "sales-e2e-password-1",
} as const;

export const E2E_PORT = 3100;

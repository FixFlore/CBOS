import { defineConfig } from "drizzle-kit";

// Used only to generate SQL migrations from the schema. Migrations are applied by
// `npm run db:migrate` (scripts/migrate.ts), which backs up first and verifies invariants.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});

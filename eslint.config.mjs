import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Layer rules (ADR-012, docs/architecture.md § Layers):
// - repositories may only be imported by use cases (and tests);
// - UI code may not import the database, repositories or domain internals.
const repositoryImports = {
  group: ["@/server/repositories", "@/server/repositories/*"],
  message: "Repositories are only importable from src/server/usecases (ADR-012).",
};
const dbImports = {
  group: ["@/server/db", "@/server/db/*"],
  message: "UI code must not access the database; call a use case (ADR-012).",
};
const domainImports = {
  group: ["@/server/domain/*"],
  message: "UI code must not import domain internals; call a use case (ADR-012).",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".next-sample/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "data/**",
    "brag-output*/**",
    "drizzle/**",
    "playwright-report/**",
    "test-results/**",
    "docs/**",
  ]),
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    ignores: ["src/server/usecases/**", "src/server/repositories/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [repositoryImports] }] },
  },
  {
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: ["src/app/api/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [repositoryImports, dbImports, domainImports] },
      ],
    },
  },
]);

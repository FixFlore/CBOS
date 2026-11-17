// npm run sample:dev — the BOLD OS sample on http://127.0.0.1:3200, beside the normal dev server:
// its own data directory and its own build directory (ADR-035).
import { spawn } from "node:child_process";

const env = { ...process.env, DATA_DIR: "./data-sample", NEXT_DIST_DIR: ".next-sample" };
const next = spawn("npx", ["next", "dev", "--hostname", "127.0.0.1", "--port", "3200"], {
  env,
  stdio: "inherit",
  shell: true,
});
next.on("exit", (code) => process.exit(code ?? 0));

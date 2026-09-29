import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

// Shared helpers for local CLI scripts (run on the BertoOS server only).

export function loadEnv(): void {
  for (const f of [".env.local", ".env"]) {
    const p = path.resolve(f);
    if (fs.existsSync(p)) process.loadEnvFile(p);
  }
}

export function parseArgs(argv = process.argv.slice(2)) {
  const flags: Record<string, string | true> = {};
  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) flags[k!] = v;
      else if (argv[i + 1] && !argv[i + 1]!.startsWith("--")) flags[k!] = argv[++i]!;
      else flags[k!] = true;
    } else positional.push(a);
  }
  return { flags, positional };
}

/** Reads a password without echoing it. Passwords are never accepted as command-line arguments. */
export function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const out = rl as unknown as {
      _writeToOutput?: (s: string) => void;
      output: NodeJS.WriteStream;
    };
    let muted = false;
    out._writeToOutput = (s: string) => {
      if (!muted) out.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

/** Password from an environment variable named by --password-env (automation), else prompt twice. */
export async function readNewPassword(flags: Record<string, string | true>): Promise<string> {
  const envName = flags["password-env"];
  if (typeof envName === "string") {
    const v = process.env[envName];
    if (!v) throw new Error(`Environment variable ${envName} is empty`);
    return v;
  }
  const a = await promptHidden("New password (min. 12 characters): ");
  const b = await promptHidden("Repeat password: ");
  if (a !== b) throw new Error("Passwords do not match");
  return a;
}

export function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

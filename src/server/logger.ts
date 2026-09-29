import fs from "node:fs";
import path from "node:path";

// Structured JSON-lines logger. Writes to stdout and, when a log directory is configured, to
// data/logs/app-YYYY-MM-DD.log (one file per day). Sensitive values are redacted by key name:
// passwords, tokens, secrets, cookies, API keys, cost/margin values and contact data
// (bertoos-security rule 15).

type Level = "debug" | "info" | "warn" | "error";
const order: Record<Level | "silent", number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

const SENSITIVE_KEY =
  /pass(word)?|token|secret|cookie|authori[sz]ation|api[-_]?key|session|cost|margin|email|phone|latitude|longitude|gps/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

let minLevel: Level | "silent" = (process.env.LOG_LEVEL as Level | "silent" | undefined) ?? "info";
let logDir: string | null = null;

export function configureLogger(opts: { level?: Level | "silent"; dir?: string | null }) {
  if (opts.level) minLevel = opts.level;
  if (opts.dir !== undefined) {
    logDir = opts.dir;
    if (logDir) fs.mkdirSync(logDir, { recursive: true });
  }
}

function write(level: Level, msg: string, data?: Record<string, unknown>) {
  if (order[level] < order[minLevel]) return;
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg,
    ...(data ? (redact(data) as Record<string, unknown>) : {}),
  });
  (level === "error" || level === "warn" ? process.stderr : process.stdout).write(line + "\n");
  if (logDir) {
    const file = path.join(logDir, `app-${new Date().toISOString().slice(0, 10)}.log`);
    try {
      fs.appendFileSync(file, line + "\n");
    } catch {
      // Logging must never break a request.
    }
  }
}

export const logger = {
  debug: (msg: string, data?: Record<string, unknown>) => write("debug", msg, data),
  info: (msg: string, data?: Record<string, unknown>) => write("info", msg, data),
  warn: (msg: string, data?: Record<string, unknown>) => write("warn", msg, data),
  error: (msg: string, data?: Record<string, unknown>) => write("error", msg, data),
};

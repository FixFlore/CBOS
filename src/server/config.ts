import "server-only";
import path from "node:path";
import { z } from "zod";

// All configuration comes from the environment (.env.local, never committed). Values are
// validated once and fail loudly; secrets are never given defaults.
const intFromEnv = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATA_DIR: z.string().default("./data"),
  DATABASE_PATH: z.string().optional(),
  APP_SECRET: z.string().min(32, "APP_SECRET must be at least 32 characters"),
  BACKUP_ENCRYPTION_KEY: z.string().optional(),
  SESSION_IDLE_MINUTES: intFromEnv(120),
  SESSION_ABSOLUTE_HOURS: intFromEnv(12),
  LOGIN_MAX_FAILURES: intFromEnv(5),
  LOGIN_WINDOW_MINUTES: intFromEnv(15),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  MEDIA_MAX_FILE_MB: intFromEnv(200),
  MEDIA_MAX_PIXELS: intFromEnv(150_000_000),
  MEDIA_NEAR_DUPLICATE_MAX_DISTANCE: z.coerce.number().int().min(0).max(32).default(8),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
  // Server-side PDFs (ADR-033): the app's own local address and the browser that renders it.
  PDF_RENDER_URL: z.url().default("http://127.0.0.1:3000"),
  PDF_BROWSER_CHANNEL: z.string().default("msedge"),
});

export type AppConfig = {
  env: "development" | "production" | "test";
  dataDir: string;
  databasePath: string;
  appSecret: string;
  backupKey: Buffer | null;
  session: { idleMinutes: number; absoluteHours: number };
  login: { maxFailures: number; windowMinutes: number };
  trustProxy: boolean;
  media: { maxFileBytes: number; maxPixels: number; nearDuplicateMaxDistance: number };
  logLevel: "debug" | "info" | "warn" | "error" | "silent";
  pdf: { renderUrl: string; browserChannel: string };
};

export function parseBackupKey(raw: string | undefined): Buffer | null {
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("BACKUP_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return key;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(/*turbopackIgnore: true*/ ".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid BertoOS configuration — ${issues}. See .env.example.`);
  }
  const e = parsed.data;
  const dataDir = path.resolve(/*turbopackIgnore: true*/ e.DATA_DIR);
  return {
    env: e.NODE_ENV,
    dataDir,
    databasePath: path.resolve(
      /*turbopackIgnore: true*/ e.DATABASE_PATH ??
        path.join(/*turbopackIgnore: true*/ dataDir, "bertoos.db"),
    ),
    appSecret: e.APP_SECRET,
    backupKey: parseBackupKey(e.BACKUP_ENCRYPTION_KEY),
    session: { idleMinutes: e.SESSION_IDLE_MINUTES, absoluteHours: e.SESSION_ABSOLUTE_HOURS },
    login: { maxFailures: e.LOGIN_MAX_FAILURES, windowMinutes: e.LOGIN_WINDOW_MINUTES },
    trustProxy: e.TRUST_PROXY,
    media: {
      maxFileBytes: e.MEDIA_MAX_FILE_MB * 1024 * 1024,
      maxPixels: e.MEDIA_MAX_PIXELS,
      nearDuplicateMaxDistance: e.MEDIA_NEAR_DUPLICATE_MAX_DISTANCE,
    },
    logLevel: e.LOG_LEVEL,
    pdf: { renderUrl: e.PDF_RENDER_URL.replace(/\/$/, ""), browserChannel: e.PDF_BROWSER_CHANNEL },
  };
}

let cached: AppConfig | null = null;

/** Process-wide configuration, parsed lazily so builds do not require runtime secrets. */
export function getConfig(): AppConfig {
  cached ??= loadConfig();
  return cached;
}

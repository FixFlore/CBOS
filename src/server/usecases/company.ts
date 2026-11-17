import { authorize } from "../auth/permissions";
import type { Context } from "../context";
import { nowIso, type Db } from "../db/client";
import {
  brandOf,
  companySettingsSchema,
  DEFAULT_COMPANY,
  documentDetails,
  type CompanySettings,
} from "../domain/company";
import { ValidationError } from "../errors";
import { logger } from "../logger";
import { findCompanyRow, saveCompanyRow } from "../repositories/company";
import { recordAudit } from "./audit";

// Settings → Company (ADR-035): the brand and legal details of the company running this install.

function read(db: Pick<Db, "select">): CompanySettings {
  const row = findCompanyRow(db);
  if (!row) return DEFAULT_COMPANY;
  const r = companySettingsSchema.safeParse(JSON.parse(row.dataJson));
  if (r.success) return r.data;
  logger.error("company settings invalid, using defaults", { issues: r.error.issues.length });
  return DEFAULT_COMPANY;
}

/** Public brand: login screen (before sign-in), app shell, page title. No legal or bank data. */
export function getBrand(deps: { db: Pick<Db, "select"> }) {
  return brandOf(read(deps.db));
}

/** Company block for documents. Callers are use cases that already authorized the document. */
export function companyDocumentDetails(db: Pick<Db, "select">) {
  return documentDetails(read(db));
}

export function getCompanySettings(ctx: Context): CompanySettings {
  authorize(ctx, "company.manage");
  return read(ctx.db);
}

/**
 * Replaces the settings. Images: a field left out keeps the current image, "" removes it.
 * Sent offers are not affected: they froze the company block when sent (ADR-013).
 */
export function updateCompanySettings(ctx: Context, raw: unknown) {
  const actor = authorize(ctx, "company.manage");
  const current = read(ctx.db);
  const merged = { ...current, ...(raw as object) };
  const r = companySettingsSchema.safeParse(merged);
  if (!r.success)
    throw new ValidationError(
      "Invalid input",
      r.error.issues.map((i) => ({ path: i.path, message: i.message })),
    );
  const next = r.data;
  const changed = (Object.keys(next) as (keyof CompanySettings)[]).filter(
    (k) => JSON.stringify(next[k]) !== JSON.stringify(current[k]),
  );
  ctx.db.transaction((tx) => {
    saveCompanyRow(tx, JSON.stringify(next), nowIso());
    recordAudit(tx, {
      userId: actor.userId,
      action: "company.updated",
      entity: "company",
      entityId: 1,
      changes: { fields: changed.join(", ") },
    });
  });
  return next;
}

export const COMPANY_IMAGES = [
  "logo",
  "logoOnDark",
  "documentLogo",
  "catalogLogo",
  "documentBackground",
] as const;
export type CompanyImage = (typeof COMPANY_IMAGES)[number];

/** Image type from its first bytes (the browser's file type is not trusted). */
function sniff(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  const head = new TextDecoder().decode(b.subarray(0, 512)).trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(head)) return "image/svg+xml";
  return null;
}

/** Sets (bytes) or removes (null) one of the company images. */
export function setCompanyImage(ctx: Context, input: { field: string; bytes: Uint8Array | null }) {
  if (!(COMPANY_IMAGES as readonly string[]).includes(input.field))
    throw new ValidationError("Invalid input", [{ path: ["field"], message: "unknown" }]);
  let value = "";
  if (input.bytes) {
    const mime = sniff(input.bytes);
    if (!mime) throw new ValidationError("Invalid input", [{ path: ["file"], message: "type" }]);
    value = `data:${mime};base64,${Buffer.from(input.bytes).toString("base64")}`;
  }
  return updateCompanySettings(ctx, { [input.field]: value });
}

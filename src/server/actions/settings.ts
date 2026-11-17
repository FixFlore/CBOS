"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "../auth/request-context";
import { PERMISSION_KEYS } from "../auth/permissions";
import { isAppError } from "../errors";
import { logger } from "../logger";
import {
  createRole,
  createShowroom,
  setRolePermissions,
  updateShowroomDetails,
} from "../usecases/access";
import { setCompanyImage, updateCompanySettings } from "../usecases/company";

// Settings → Roles & permissions, Showrooms (ADR-031), Company (ADR-035). Thin adapters; outcome codes in the URL.

async function run(
  f: FormData,
  page: string,
  fn: (ctx: Awaited<ReturnType<typeof getRequestContext>>) => unknown,
) {
  const raw = String(f.get("locale") ?? "sq");
  const locale = isLocale(raw) ? raw : "sq";
  const ctx = await getRequestContext();
  let error: string | null = null;
  try {
    fn(ctx);
  } catch (e) {
    error = !isAppError(e)
      ? "internal"
      : e.code === "forbidden" || e.code === "unauthenticated"
        ? "forbidden"
        : e.code === "conflict"
          ? "conflict"
          : "invalid";
    if (error === "internal")
      logger.error("settings action failed", { requestId: ctx.requestId, error: e });
  }
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/settings/${page}?${error ? `error=${error}` : "ok=saved"}`);
}

/** One form per role column: each permission is "" (none) or a scope. */
export async function setRolePermissionsAction(f: FormData) {
  await run(f, "roles", (ctx) =>
    setRolePermissions(ctx, {
      roleKey: String(f.get("roleKey") ?? ""),
      grants: PERMISSION_KEYS.flatMap((permission) => {
        const scope = String(f.get(`p:${permission}`) ?? "");
        return scope ? [{ permission, scope }] : [];
      }),
    }),
  );
}

export async function createRoleAction(f: FormData) {
  await run(f, "roles", (ctx) =>
    createRole(ctx, {
      key: String(f.get("key") ?? ""),
      nameSq: String(f.get("nameSq") ?? ""),
      nameEn: String(f.get("nameEn") ?? ""),
      scoped: f.get("scoped") === "on",
    }),
  );
}

export async function createShowroomAction(f: FormData) {
  await run(f, "showrooms", (ctx) =>
    createShowroom(ctx, {
      name: String(f.get("name") ?? ""),
      address: String(f.get("address") ?? ""),
    }),
  );
}

export async function updateShowroomAction(f: FormData) {
  await run(f, "showrooms", (ctx) =>
    updateShowroomDetails(ctx, {
      id: Number(f.get("id")),
      name: String(f.get("name") ?? ""),
      address: String(f.get("address") ?? ""),
      active: f.get("active") === "on",
    }),
  );
}

const COMPANY_TEXT = [
  "productName",
  "name",
  "slogan",
  "legalName",
  "signatureName",
  "address",
  "headquarters",
  "nui",
  "vatNumber",
  "phone",
  "email",
  "web",
  "accent",
] as const;

/** One bank per line, fields separated by "|": "Bank | IBAN" (export: "| SWIFT | address"). */
function bankLines(v: FormDataEntryValue | null) {
  return String(v ?? "")
    .split(/\r?\n/)
    .map((l) => l.split("|").map((s) => s.trim()))
    .filter((p) => p.some(Boolean));
}

export async function updateCompanyAction(f: FormData) {
  await run(f, "company", (ctx) =>
    updateCompanySettings(ctx, {
      ...Object.fromEntries(COMPANY_TEXT.map((k) => [k, String(f.get(k) ?? "")])),
      banks: bankLines(f.get("banks")).map(([bank, iban]) => ({ bank, iban })),
      exportBanks: bankLines(f.get("exportBanks")).map(([bank, iban, swift, address]) => ({
        bank,
        iban,
        swift: swift ?? "",
        address: address ?? "",
      })),
    }),
  );
}

export async function setCompanyImageAction(f: FormData) {
  const file = f.get("file");
  const bytes =
    f.get("remove") === "on" || !(file instanceof File) || file.size === 0
      ? null
      : new Uint8Array(await file.arrayBuffer());
  if (bytes === null && f.get("remove") !== "on") return; // nothing chosen
  await run(f, "company", (ctx) => setCompanyImage(ctx, { field: String(f.get("field")), bytes }));
}

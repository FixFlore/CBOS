"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "../auth/request-context";
import { SESSION_COOKIE } from "../auth/tokens";
import { isAppError } from "../errors";
import { logger } from "../logger";
import {
  changeOwnPassword,
  createUser,
  resetUserPassword,
  setUserStatus,
  updateUserProfile,
} from "../usecases/users";

// Thin adapters for user management. Outcomes are reported with short, non-sensitive codes in the
// URL (?ok=… / ?error=…); passwords never leave the form POST.

export type UserActionError =
  | "invalid"
  | "password_policy"
  | "email_taken"
  | "conflict"
  | "last_owner"
  | "self_deactivate"
  | "self_role"
  | "showroom_required"
  | "wrong_current"
  | "mismatch"
  | "same_password"
  | "rate_limited"
  | "forbidden"
  | "internal";

function localeOf(formData: FormData) {
  const raw = String(formData.get("locale") ?? "sq");
  return isLocale(raw) ? raw : "sq";
}

function errorCode(e: unknown): UserActionError {
  if (!isAppError(e)) return "internal";
  const reason = (e.details as { reason?: string } | undefined)?.reason;
  if (
    reason === "password_policy" ||
    reason === "last_owner" ||
    reason === "self_deactivate" ||
    reason === "self_role" ||
    reason === "showroom_required"
  ) {
    return reason;
  }
  if (reason === "same_password") return "same_password";
  switch (e.code) {
    case "conflict":
      return e.message.includes("Email") ? "email_taken" : "conflict";
    case "invalid_credentials":
      return "wrong_current";
    case "rate_limited":
      return "rate_limited";
    case "forbidden":
    case "unauthenticated":
      return "forbidden";
    default:
      return "invalid";
  }
}

async function run(
  formData: FormData,
  fn: (ctx: Awaited<ReturnType<typeof getRequestContext>>) => unknown | Promise<unknown>,
  ok: string,
) {
  const locale = localeOf(formData);
  const ctx = await getRequestContext();
  let error: UserActionError | null = null;
  try {
    await fn(ctx);
  } catch (e) {
    error = errorCode(e);
    if (error === "internal")
      logger.error("user action failed", { requestId: ctx.requestId, error: e });
  }
  revalidatePath(`/${locale}/users`);
  redirect(`/${locale}/users?${error ? `error=${error}` : `ok=${ok}`}`);
}

const num = (formData: FormData, key: string) => Number(formData.get(key));

const showroomIds = (formData: FormData) => formData.getAll("showroomIds").map((v) => Number(v));

export async function createUserAction(formData: FormData) {
  await run(
    formData,
    (ctx) =>
      createUser(ctx, {
        name: formData.get("name"),
        email: formData.get("email"),
        phone: String(formData.get("phone") ?? ""),
        password: formData.get("password"),
        role: formData.get("role"),
        showroomIds: showroomIds(formData),
      }),
    "created",
  );
}

export async function updateUserAction(formData: FormData) {
  await run(
    formData,
    (ctx) =>
      updateUserProfile(ctx, {
        userId: num(formData, "userId"),
        version: num(formData, "version"),
        name: formData.get("name"),
        phone: String(formData.get("phone") ?? ""),
        role: formData.get("role"),
        showroomIds: showroomIds(formData),
      }),
    "updated",
  );
}

export async function setUserStatusAction(formData: FormData) {
  await run(
    formData,
    (ctx) =>
      setUserStatus(ctx, {
        userId: num(formData, "userId"),
        version: num(formData, "version"),
        status: formData.get("status"),
      }),
    "updated",
  );
}

export async function resetUserPasswordAction(formData: FormData) {
  await run(
    formData,
    (ctx) =>
      resetUserPassword(ctx, {
        userId: num(formData, "userId"),
        version: num(formData, "version"),
        password: formData.get("password"),
      }),
    "password_reset",
  );
}

/** Own password change: on success every session ends, including this one → sign in again. */
export async function changeOwnPasswordAction(formData: FormData) {
  const locale = localeOf(formData);
  const ctx = await getRequestContext();
  const next = String(formData.get("newPassword") ?? "");
  let error: UserActionError | null = null;
  if (next !== String(formData.get("repeatPassword") ?? "")) {
    error = "mismatch";
  } else {
    try {
      await changeOwnPassword(ctx, {
        currentPassword: formData.get("currentPassword"),
        newPassword: next,
      });
    } catch (e) {
      error = errorCode(e);
      if (error === "internal") {
        logger.error("password change failed", { requestId: ctx.requestId, error: e });
      }
    }
  }
  if (error) redirect(`/${locale}/account?error=${error}`);
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  redirect(`/${locale}/login?changed=1`);
}

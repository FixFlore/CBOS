"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HOME_FILM_COOKIE } from "@/lib/shared/home-film";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "../auth/request-context";
import { SESSION_COOKIE } from "../auth/tokens";
import { isAppError } from "../errors";
import { logger } from "../logger";
import { login, logout } from "../usecases/auth";

export type LoginState = { error: "invalid" | "rate_limited" | "generic" | null };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const rawLocale = String(formData.get("locale") ?? "sq");
  const locale = isLocale(rawLocale) ? rawLocale : "sq";
  const ctx = await getRequestContext();
  try {
    const result = await login(
      { db: ctx.db, config: ctx.config },
      { email: formData.get("email"), password: formData.get("password") },
      { ip: ctx.ip },
    );
    const jar = await cookies();
    jar.delete(HOME_FILM_COOKIE); // every sign-in starts with the full welcome
    jar.set(SESSION_COOKIE, result.token, {
      httpOnly: true,
      secure: true, // localhost counts as a secure context in browsers; production is HTTPS (ADR-011)
      sameSite: "lax",
      path: "/",
      expires: new Date(result.expiresAt),
    });
  } catch (e) {
    if (isAppError(e) && (e.code === "invalid_credentials" || e.code === "validation"))
      return { error: "invalid" };
    if (isAppError(e) && e.code === "rate_limited") return { error: "rate_limited" };
    logger.error("login failed unexpectedly", { requestId: ctx.requestId, error: e });
    return { error: "generic" };
  }
  redirect(`/${locale}`);
}

export async function logoutAction(formData: FormData): Promise<void> {
  const rawLocale = String(formData.get("locale") ?? "sq");
  const locale = isLocale(rawLocale) ? rawLocale : "sq";
  const ctx = await getRequestContext();
  const jar = await cookies();
  logout({ db: ctx.db, config: ctx.config }, jar.get(SESSION_COOKIE)?.value);
  // __Host- cookies can only be cleared with the same Secure/Path attributes they were set with.
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  redirect(`/${locale}/login`);
}

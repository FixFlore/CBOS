import { NextResponse, type NextRequest } from "next/server";

// Runs before every page request (Next.js 16 "proxy", Node runtime):
// - sets a strict, per-request nonce Content-Security-Policy (architecture.md § HTTP security);
// - adds a request id for log correlation;
// - redirects "/" to the default locale.
// It is NOT an authorization layer: every use case authorizes itself (ADR-012).

const LOCALES = ["sq", "en"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/") {
    return NextResponse.redirect(new URL("/sq", request.url));
  }
  const first = pathname.split("/")[1] ?? "";
  if (!LOCALES.includes(first)) {
    return NextResponse.redirect(new URL(`/sq${pathname}`, request.url));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Dev only: Next's dev overlay sets inline style attributes. Production keeps the strict nonce
    // policy (asserted by the e2e suite: zero CSP violations).
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-request-id", crypto.randomUUID());
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|home/|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};

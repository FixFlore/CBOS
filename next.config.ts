import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Security headers for every response (architecture.md § HTTP security baseline).
// The Content-Security-Policy with a per-request nonce is set in src/proxy.ts.
const securityHeaders = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  // HSTS only in production, where Caddy terminates HTTPS on the LAN (ADR-011).
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  // The BOLD OS sample (scripts/sample/dev.mjs) builds into its own directory.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Headless browser for server-side PDFs (ADR-033): loaded from node_modules, never bundled.
  serverExternalPackages: ["playwright-core"],
  // Server Actions accept same-origin requests only (default). Caddy forwards the Host header,
  // so no extra allowedOrigins are configured on purpose.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;

import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "@/server/auth/request-context";
import { getBrand } from "@/server/usecases/company";
import "../globals.css";

// The page title and accent colour come from Settings → Company (ADR-035).
export async function generateMetadata(): Promise<Metadata> {
  const brand = getBrand(await getRequestContext());
  return {
    title: brand.productName,
    description: brand.name,
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = { themeColor: "#f7f4ef", width: "device-width", initialScale: 1 };

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Reading request headers makes every page dynamic, which the per-request CSP nonce requires.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const { accent } = getBrand(await getRequestContext());
  return (
    <html lang={locale}>
      <head>
        {/* accent is validated as #rrggbb (domain/company.ts) */}
        <style
          nonce={nonce}
        >{`:root{--color-bronze:${accent};--color-bronze-dark:color-mix(in srgb,${accent} 80%,black)}`}</style>
      </head>
      <body className="min-h-dvh bg-ivory text-ink">{children}</body>
    </html>
  );
}

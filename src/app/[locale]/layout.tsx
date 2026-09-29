import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isLocale } from "@/lib/shared/i18n";
import "../globals.css";

export const metadata: Metadata = {
  title: "BertoOS",
  description: "Ciao Berto internal system",
  robots: { index: false, follow: false },
};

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
  await headers();
  return (
    <html lang={locale}>
      <body className="min-h-dvh bg-ivory text-ink">{children}</body>
    </html>
  );
}

"use client";

import { useParams } from "next/navigation";
import { getDictionary, isLocale, t } from "@/lib/shared/i18n";

// Generic error boundary: never shows internal details (they are logged server-side).
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ locale: string }>();
  const dict = getDictionary(isLocale(params.locale ?? "") ? (params.locale as "sq" | "en") : "sq");
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="display text-xl">{t(dict, "errors.title")}</h1>
      <button
        onClick={reset}
        className="min-h-11 rounded-[var(--radius-card)] border border-line px-5 text-sm hover:border-bronze"
      >
        {t(dict, "errors.retry")}
      </button>
    </main>
  );
}

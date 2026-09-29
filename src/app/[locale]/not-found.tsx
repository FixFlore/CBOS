import { getDictionary, t } from "@/lib/shared/i18n";

export default function NotFound() {
  const dict = getDictionary("sq");
  const en = getDictionary("en");
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display text-xl">{t(dict, "errors.not_found")}</h1>
      <p className="text-sm text-stone">{t(en, "errors.not_found")}</p>
    </main>
  );
}

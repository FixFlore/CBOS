import en from "@/i18n/ui/en.json";
import sq from "@/i18n/ui/sq.json";

// UI i18n: Albanian first (default), English second. No hard-coded user-facing strings.
export const LOCALES = ["sq", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "sq";

export type Dictionary = typeof sq;
const dictionaries: Record<Locale, Dictionary> = { sq, en };

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Dictionary>;

/** t(dict, "media.results", { count: 3 }) — missing keys fall back to the key itself. */
export function t(
  dict: Dictionary,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const value = key
    .split(".")
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);
  let text = typeof value === "string" ? value : key;
  if (params)
    for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}

export function formatBytes(bytes: number, locale: Locale): string {
  const units = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(locale === "sq" ? "sq-AL" : "en-GB", { maximumFractionDigits: 1 }).format(v)} ${units[i]}`;
}

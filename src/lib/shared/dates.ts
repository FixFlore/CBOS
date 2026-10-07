// Dates as people in Kosovo write them: 05.10.2026. Stored as ISO (YYYY-MM-DD or a UTC
// timestamp); shown and typed as DD.MM.YYYY. Browsers' own date pickers follow the browser
// language (often MM/DD/YYYY), so BertoOS uses plain text fields with this format instead.

const kosovoDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade" });

/** "2026-10-05" or a UTC timestamp → "05.10.2026" (timestamps in Kosovo local time). */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const day = iso.length === 10 ? iso : kosovoDay.format(new Date(iso));
  return `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
}

/** "5.10.2026", "05/10/2026", "05-10-2026" or "2026-10-05" → "2026-10-05"; anything else → "". */
export function parseDay(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  const [y, m, d] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : dmy
      ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
      : [0, 0, 0];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return ""; // e.g. 31.02.
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

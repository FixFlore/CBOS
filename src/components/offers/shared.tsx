import { Field, inputClass } from "@/components/ui/primitives";
import { t, type Dictionary, type MessageKey } from "@/lib/shared/i18n";

// Shared bits of the clients & offers screens.

const ERRORS = [
  "invalid",
  "conflict",
  "forbidden",
  "not_found",
  "extra_too_big",
  "no_price",
  "leather_only",
  "option_no_price",
  "approval_needed",
  "empty",
  "future_date",
  "above_balance",
  "above_total",
  "invoice_number_taken",
  "internal",
] as const;

export function Flash({ dict, ok, error }: { dict: Dictionary; ok?: string; error?: string }) {
  const err = ERRORS.find((e) => e === error);
  if (err)
    return (
      <p
        role="alert"
        className="mb-6 rounded-[var(--radius-card)] border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust"
      >
        {t(dict, `offer_errors.${err}` as MessageKey)}
      </p>
    );
  if (ok === "saved")
    return (
      <p
        role="status"
        className="flash-out mb-6 rounded-[var(--radius-card)] bg-moss/10 px-4 py-3 text-sm text-moss"
      >
        {t(dict, "offers.saved")}
      </p>
    );
  return null;
}

/** Badge tone of an offer's status (expired is derived). */
export const offerTone = (status: string, expired = false) =>
  expired || status === "rejected"
    ? "bad"
    : status === "accepted"
      ? "good"
      : status === "sent"
        ? "accent"
        : status === "draft"
          ? "warn"
          : "neutral";

type ClientValues = {
  type: "individual" | "company";
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  building: string | null;
  floor: string | null;
  vatNumber: string | null;
};

/** The client fields, as on the real offer (Klienti, Nr. tel., Adresa, Objekti, Kati, Nr. TVSH, E-mail). */
export function ClientFields({
  dict,
  c,
  requireName = true,
  showrooms = [],
}: {
  dict: Dictionary;
  c?: ClientValues & { showroomId?: number | null };
  requireName?: boolean;
  /** The showrooms this user may put the client in; a choice appears when there are several. */
  showrooms?: { id: number; name: string }[];
}) {
  const input = (name: keyof ClientValues, label: MessageKey, hint?: MessageKey, type = "text") => (
    <Field label={t(dict, label)}>
      <input
        name={name}
        type={type}
        defaultValue={c?.[name] ?? ""}
        placeholder={hint ? t(dict, hint) : undefined}
        required={requireName && name === "name"}
        autoComplete="off"
        className={inputClass}
      />
    </Field>
  );
  // Short by default: name and phone; everything else under "more" (open when it has values).
  const extra =
    c?.type === "company" ||
    [c?.email, c?.address, c?.building, c?.floor, c?.vatNumber].some(Boolean);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {input("name", "clients.name")}
      {input("phone", "clients.phone", undefined, "tel")}
      {showrooms.length > 1 && (
        <Field label={t(dict, "clients.showroom")}>
          <select
            name="showroomId"
            defaultValue={c?.showroomId ?? showrooms[0]!.id}
            className={inputClass}
          >
            {showrooms.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <details open={extra} className="group sm:col-span-2">
        <summary className="cursor-pointer list-none text-xs tracking-wide text-stone hover:text-ink">
          <span className="group-open:hidden">+ </span>
          {t(dict, "clients.more_fields")}
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={t(dict, "clients.type")}>
            <select name="type" defaultValue={c?.type ?? "individual"} className={inputClass}>
              <option value="individual">{t(dict, "clients.individual")}</option>
              <option value="company">{t(dict, "clients.company")}</option>
            </select>
          </Field>
          {input("email", "clients.email", undefined, "email")}
          {input("address", "clients.address")}
          {input("building", "clients.building", "clients.building_hint")}
          {input("floor", "clients.floor", "clients.floor_hint")}
          {input("vatNumber", "clients.vat")}
        </div>
      </details>
    </div>
  );
}

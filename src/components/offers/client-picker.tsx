"use client";

import { useState, type ReactNode } from "react";
import { inputClass } from "@/components/ui/primitives";

// Choose the offer's client: search by name / phone, or "+ new client" (the short client form).
// One picker everywhere an offer is made, so sales learn it once.

export type PickerClient = {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
};

/** Lower case, no diacritics, phone digits only — "Gjyshinca" finds "gjyshinca", "044 1" finds "0441…". */
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // accents (ë → e, ç → c)
    .replace(/[\s\-/]/g, "");

export function ClientPicker({
  clients,
  initialId = null,
  newClientFields,
  labels,
}: {
  clients: PickerClient[];
  initialId?: number | null;
  /** The client form (rendered on the server) shown when a new client is made. */
  newClientFields: ReactNode;
  labels: { search: string; newClient: string; change: string; noMatch: string; cancel: string };
}) {
  const [selected, setSelected] = useState<PickerClient | null>(
    clients.find((c) => c.id === initialId) ?? null,
  );
  const [isNew, setIsNew] = useState(false);
  const [q, setQ] = useState("");
  const query = norm(q);
  const matches = query
    ? clients
        .filter((c) => norm(`${c.name} ${c.phone ?? ""} ${c.address ?? ""}`).includes(query))
        .slice(0, 8)
    : [];

  if (selected)
    return (
      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-sand/40 px-4 py-3">
        <input type="hidden" name="clientId" value={selected.id} />
        <span className="min-w-0">
          <span className="block truncate font-medium">{selected.name}</span>
          <span className="block truncate text-xs text-stone">
            {[selected.phone, selected.address].filter(Boolean).join(" · ")}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="min-h-11 shrink-0 text-xs tracking-wide text-stone underline hover:text-ink"
        >
          {labels.change}
        </button>
      </div>
    );

  if (isNew)
    return (
      <div className="flex flex-col gap-3">
        <input type="hidden" name="clientId" value="" />
        {newClientFields}
        <button
          type="button"
          onClick={() => setIsNew(false)}
          className="min-h-11 self-start text-xs tracking-wide text-stone underline hover:text-ink"
        >
          {labels.cancel}
        </button>
      </div>
    );

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="clientId" value="" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={labels.search}
        aria-label={labels.search}
        autoComplete="off"
        className={inputClass}
      />
      {query && (
        <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-card)] border border-line">
          {matches.length === 0 && (
            <li className="px-4 py-3 text-sm text-stone">{labels.noMatch}</li>
          )}
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setSelected(c)}
                className="flex min-h-11 w-full flex-col items-start px-4 py-2 text-left hover:bg-sand/60"
              >
                <span className="text-sm">{c.name}</span>
                <span className="text-xs text-stone">
                  {[c.phone, c.address].filter(Boolean).join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setIsNew(true)}
        className="min-h-11 self-start text-sm tracking-wide text-bronze-dark hover:underline"
      >
        + {labels.newClient}
      </button>
    </div>
  );
}

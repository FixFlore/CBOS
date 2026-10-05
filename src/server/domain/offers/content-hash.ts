import crypto from "node:crypto";

// Content hash of an offer revision (ADR-013): SHA-256 of the canonical client-visible content.
// An approval is valid only while the revision still has the hash that was approved; any change to
// a line, a discount, the texts or the terms produces a new hash and so needs a new approval.

type HashLine = {
  position: number;
  kind: string;
  sellableId: number | null;
  groupLabel: string | null;
  displayCode: string | null;
  name: string;
  description: string | null;
  material: string | null;
  materialText: string | null;
  dimensionsText: string | null;
  componentsJson: string | null;
  optionsJson: string | null;
  unitCode: string;
  qtyMilli: number;
  unitPriceMinor: number;
  discountBp: number;
};

export function contentHash(
  offer: { kind: string; clientId: number; currency: string },
  rev: {
    locale: string;
    designer: string | null;
    deliveryText: string | null;
    notes: string | null;
    extraDiscountMinor: number;
    vatRateBp: number;
    advanceBp: number;
    validDays: number;
  },
  lines: HashLine[],
): string {
  const canonical = JSON.stringify([
    offer.kind,
    offer.clientId,
    offer.currency,
    rev.locale,
    rev.designer,
    rev.deliveryText,
    rev.notes,
    rev.extraDiscountMinor,
    rev.vatRateBp,
    rev.advanceBp,
    rev.validDays,
    [...lines]
      .sort((a, b) => a.position - b.position)
      .map((l) => [
        l.kind,
        l.sellableId,
        l.groupLabel,
        l.displayCode,
        l.name,
        l.description,
        l.material,
        l.materialText,
        l.dimensionsText,
        l.componentsJson,
        l.optionsJson,
        l.unitCode,
        l.qtyMilli,
        l.unitPriceMinor,
        l.discountBp,
      ]),
  ]);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

/** Today's date in Kosovo (YYYY-MM-DD) — validity and offer numbers use local time. */
export function localDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Belgrade" }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

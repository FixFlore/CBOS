import { divRoundHalfUp } from "@/lib/shared/money";

// Offer rules and totals (docs/product-model.md § 6 Totals, ADR-029). Integer minor units only;
// rounding half-up happens only here.

// Owner answers 2026-09-30 (C3, C4, C6, ADR-029). Each revision snapshots them.
// ponytail: constants until the owner needs a settings screen; then a settings table.
export const VAT_RATE_BP = 1800;
export const SALES_DISCOUNT_LIMIT_BP = 500;
export const VALID_DAYS = 7;
export const ADVANCE_BP = 7000;

const round = (n: bigint, d: bigint) => Number(divRoundHalfUp(n, d));

/** Export price: local VAT-inclusive price ÷ (1 + VAT), to the cent (owner, B3). */
export function exportPrice(localMinor: number, vatRateBp = VAT_RATE_BP): number {
  return round(BigInt(localMinor) * 10_000n, BigInt(10_000 + vatRateBp));
}

export function lineAmounts(unitPriceMinor: number, qtyMilli: number, discountBp: number) {
  const grossMinor = round(BigInt(unitPriceMinor) * BigInt(qtyMilli), 1000n);
  const discountMinor = round(BigInt(grossMinor) * BigInt(discountBp), 10_000n);
  return { grossMinor, discountMinor, netMinor: grossMinor - discountMinor };
}

/** The advance ("paradhënia") of a total, half-up to the cent. */
export function advanceOf(totalMinor: number, advanceBp: number): number {
  return round(BigInt(totalMinor) * BigInt(advanceBp), 10_000n);
}

export type TotalsLine = {
  kind: "variant" | "bundle" | "custom";
  grossMinor: number;
  netMinor: number;
  groupLabel: string | null;
};

export function offerTotals(
  lines: TotalsLine[],
  r: { extraDiscountMinor: number; vatRateBp: number; advanceBp: number; export: boolean },
) {
  const subtotal = lines.reduce((s, l) => s + l.netMinor, 0);
  const gross = lines.reduce((s, l) => s + l.grossMinor, 0);
  const total = subtotal - r.extraDiscountMinor;
  // Domestic prices include VAT (shown as "of which VAT"); export is zero-rated.
  const vat = r.export ? 0 : total - round(BigInt(total) * 10_000n, BigInt(10_000 + r.vatRateBp));
  const advance = advanceOf(total, r.advanceBp);
  // Effective discount over catalog lines (line % and extra € together, § Effective discount).
  const listValue = lines.filter((l) => l.kind !== "custom").reduce((s, l) => s + l.grossMinor, 0);
  const customNet = lines.filter((l) => l.kind === "custom").reduce((s, l) => s + l.netMinor, 0);
  const given = listValue - (total - customNet);
  const effectiveDiscountBp =
    listValue > 0 && given > 0 ? round(BigInt(given) * 10_000n, BigInt(listValue)) : 0;
  const groups = new Map<string, number>();
  for (const l of lines)
    if (l.groupLabel) groups.set(l.groupLabel, (groups.get(l.groupLabel) ?? 0) + l.netMinor);
  return {
    grossMinor: gross,
    lineDiscountMinor: gross - subtotal,
    subtotalMinor: subtotal,
    extraDiscountMinor: r.extraDiscountMinor,
    totalMinor: total,
    vatMinor: vat,
    advanceMinor: advance,
    remainingMinor: total - advance,
    effectiveDiscountBp,
    groups: [...groups].map(([label, netMinor]) => ({ label, netMinor })),
  };
}

export type ApprovalReason = "discount" | "custom" | "export";

/** Why a revision will need the owner's approval (enforced from step 2 on). */
export function approvalReasons(
  lines: TotalsLine[],
  effectiveDiscountBp: number,
  isExport: boolean,
): ApprovalReason[] {
  return [
    ...(effectiveDiscountBp > SALES_DISCOUNT_LIMIT_BP ? (["discount"] as const) : []),
    ...(lines.some((l) => l.kind === "custom") ? (["custom"] as const) : []),
    ...(isExport ? (["export"] as const) : []),
  ];
}

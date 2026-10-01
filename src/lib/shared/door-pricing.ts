// Door pricing (owner, 2026-10-01; ADR-030). Integer minor units only.
// - Each door has its own standard size; every STARTED 10 cm above it, in width or in height,
//   adds 10 € (90×200 → 100×210 = +20 €). Smaller than standard = standard price (assumption,
//   to confirm with the owner).
// - The standard handle and hinges are included; another one adds its full price.

export const SIZE_STEP_MM = 100;
export const SIZE_STEP_PRICE_MINOR = 1000;

const steps = (chosenMm: number, baseMm: number) =>
  Math.ceil(Math.max(0, chosenMm - baseMm) / SIZE_STEP_MM);

export function sizeSurchargeMinor(
  base: { widthMm: number; heightMm: number },
  chosen: { widthMm: number; heightMm: number },
): number {
  return (
    (steps(chosen.widthMm, base.widthMm) + steps(chosen.heightMm, base.heightMm)) *
    SIZE_STEP_PRICE_MINOR
  );
}

/** Price added by an option: 0 for the door's standard value, else the value's full price. */
export function optionPriceMinor(
  chosenId: number,
  standardId: number | null,
  priceMinor: number | null,
): number | null {
  return chosenId === standardId ? 0 : priceMinor;
}

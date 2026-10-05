// Door pricing (owner, 2026-10-01 / 2026-10-05; ADR-030). Integer minor units only.
// - The door price covers a "free size": single doors (standard width up to 100 cm) up to 100 cm
//   wide; 1.5- and 2-leaf doors up to their own width; the height up to the door's own height.
//   Above it, every STARTED 10 cm in width or in height adds 10 € (ABSTRACT 90×200: 100×200 =
//   560 €, 101×200 = 570 €, 111×210 = 590 €). Smaller = standard price (assumption, to confirm).
// - The standard handle and hinges are included; another one adds its full price.

export const SIZE_STEP_MM = 100;
export const SIZE_STEP_PRICE_MINOR = 1000;
export const SINGLE_DOOR_FREE_WIDTH_MM = 1000;

type Size = { widthMm: number; heightMm: number };

/** The largest size the door's list price covers. */
export function freeSize(base: Size): Size {
  return {
    widthMm: base.widthMm <= SINGLE_DOOR_FREE_WIDTH_MM ? SINGLE_DOOR_FREE_WIDTH_MM : base.widthMm,
    heightMm: base.heightMm,
  };
}

const steps = (chosenMm: number, freeMm: number) =>
  Math.ceil(Math.max(0, chosenMm - freeMm) / SIZE_STEP_MM);

export function sizeSurchargeMinor(base: Size, chosen: Size): number {
  const free = freeSize(base);
  return (
    (steps(chosen.widthMm, free.widthMm) + steps(chosen.heightMm, free.heightMm)) *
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

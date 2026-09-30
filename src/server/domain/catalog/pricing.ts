import { multiplyByQuantity, type Money } from "@/lib/shared/money";

/**
 * Owner rule (2026-09-30, ADR-028): a sofa in leather costs 2 × its price in fabric — for single
 * pieces and for sets. Only the fabric price is stored; leather is always derived from it.
 */
export const LEATHER_FACTOR_MILLI = 2000;

export function leatherPrice(fabric: Money): Money {
  return multiplyByQuantity(fabric, LEATHER_FACTOR_MILLI);
}

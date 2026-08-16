// Money values are recomputed repeatedly as the ledger is edited; rounding
// to cents at each step keeps floating-point drift from accumulating.
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

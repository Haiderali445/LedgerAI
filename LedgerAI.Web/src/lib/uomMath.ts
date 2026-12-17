/**
 * Wholesale Unit-of-Measure (UOM) conversion helpers for packs, cartons, and base units.
 */
export function toBaseUnits(quantity: number, conversionFactor: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(conversionFactor) || conversionFactor <= 0) {
    return 0;
  }
  return quantity * conversionFactor;
}

export function fromBaseUnits(baseQuantity: number, conversionFactor: number): number {
  if (!Number.isFinite(baseQuantity) || !Number.isFinite(conversionFactor) || conversionFactor <= 0) {
    return 0;
  }
  return baseQuantity / conversionFactor;
}

export function calculateLineTotal(quantity: number, unitPrice: number, discount = 0): number {
  const gross = quantity * unitPrice;
  return Math.max(0, gross - discount);
}

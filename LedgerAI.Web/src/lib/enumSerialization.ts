import { normalizeEnumValue } from '@/types/enums';

export function enumToNumber<T extends string>(
  value: T | number | string,
  orderedValues: readonly T[]
): number {
  const normalized = normalizeEnumValue(value, orderedValues);
  const ordinal = normalized === undefined ? -1 : orderedValues.indexOf(normalized);
  if (ordinal < 0) {
    throw new Error(`Unsupported enum value: ${String(value)}`);
  }
  return ordinal;
}

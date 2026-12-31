export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A finite number above zero. */
export function readPositive(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined
}

/** A finite number, with anything below zero read as zero. */
export function readNonNegative(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : undefined
}

export function readStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((id): id is string => typeof id === 'string')
}

/** Clamped to 0..1. A volatility outside that range is not a slower simulation, it is a broken one. */
export function readUnitValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(1, Math.max(0, value))
}

/**
 * A headcount: non-negative, finite, and whole. Rounded rather than merely
 * clamped, because the simulator compares a roster length against this — a
 * fractional target sits permanently between two lengths, so churn adds and
 * removes on every tick and `volatility` stops governing anything.
 */
export function readCount(value: unknown, fallback: number): number {
  const count = readNonNegative(value)
  return count === undefined ? fallback : Math.round(count)
}

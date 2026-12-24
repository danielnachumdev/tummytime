import type { CareEvent } from '../api'

export const BOTTLE_UNIT_ML = 'ml'

export function normalizeBottleUnit(unit: string | null | undefined): string {
  const text = (unit ?? '').trim()
  return text || BOTTLE_UNIT_ML
}

export function isOunceUnit(unit: string): boolean {
  const key = unit.trim().toLowerCase().replace(/\s+/g, '')
  return key === 'oz' || key === 'floz' || key === 'ounce' || key === 'ounces'
}

/** Step sizes that stay usable in ml or oz. */
export function bottleStepSizes(unit: string): number[] {
  return isOunceUnit(unit) ? [0.5, 1, 2] : [5, 10, 30]
}

export function defaultBottleStep(unit: string): number {
  return isOunceUnit(unit) ? 1 : 10
}

export function parseBottleAmount(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

export function bottleAmountReady(raw: string): boolean {
  const value = parseBottleAmount(raw)
  return value != null && value > 0
}

export function formatBottleAmount(value: number, unit: string): string {
  const rounded = isOunceUnit(unit) ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100
  return String(rounded)
}

export function stepBottleAmount(raw: string, delta: number, unit: string): string {
  const current = parseBottleAmount(raw) ?? 0
  const next = Math.max(0, current + delta)
  if (next === 0) return raw.trim() === '' && delta < 0 ? '' : '0'
  return formatBottleAmount(next, unit)
}

/** Newest bottle with a positive amount, otherwise an empty ml draft. */
export function lastBottlePrefill(events: readonly CareEvent[]): { amount: string; unit: string } {
  for (const event of events) {
    if (event.kind !== 'feed_bottle') continue
    if (event.amount != null && event.amount > 0) {
      return { amount: String(event.amount), unit: normalizeBottleUnit(event.amount_unit) }
    }
  }
  return { amount: '', unit: BOTTLE_UNIT_ML }
}

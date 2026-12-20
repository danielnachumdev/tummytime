import type { TFunction } from 'i18next'

const YEAR_KEY = /^year([2-9]|1[0-8])$/

export function celebrationTitle(t: TFunction, key: string, name: string): string {
  const years = YEAR_KEY.exec(key)?.[1]
  if (years) return t('celebration_year', { name, years })
  return t(`celebration_${key}`, { name })
}

export function celebrationPeriod(t: TFunction, key: string): string {
  const years = YEAR_KEY.exec(key)?.[1]
  if (years) return t('celebratePeriod_year', { years })
  return t(`celebratePeriod_${key}`)
}

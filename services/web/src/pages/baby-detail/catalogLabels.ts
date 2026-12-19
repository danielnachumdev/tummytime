import type { TFunction } from 'i18next'

export type AgeBand = {
  key: string
  from: number
  to: number
  labelKey: string
}

export const AGE_BANDS: AgeBand[] = [
  { key: '0_3', from: 0, to: 90, labelKey: 'catalogAgeBand0_3' },
  { key: '3_6', from: 90, to: 180, labelKey: 'catalogAgeBand3_6' },
  { key: '6_9', from: 180, to: 270, labelKey: 'catalogAgeBand6_9' },
  { key: '9_12', from: 270, to: 365, labelKey: 'catalogAgeBand9_12' },
  { key: '12_18', from: 365, to: 548, labelKey: 'catalogAgeBand12_18' },
  { key: '18_24', from: 548, to: 730, labelKey: 'catalogAgeBand18_24' },
  { key: '24plus', from: 730, to: Number.POSITIVE_INFINITY, labelKey: 'catalogAgeBand24plus' },
]

export function typicalRangeLabel(fromDays: number, toDays: number, t: TFunction): string {
  if (toDays < 180) {
    return t('typicalWeeks', {
      from: Math.round(fromDays / 7),
      to: Math.round(toDays / 7),
    })
  }
  return t('typicalMonths', {
    from: Math.max(1, Math.round(fromDays / 30.4375)),
    to: Math.round(toDays / 30.4375),
  })
}

export function categoryLabel(category: string, t: TFunction): string {
  switch (category) {
    case 'motor':
      return t('categoryMotor')
    case 'language':
      return t('categoryLanguage')
    case 'food':
      return t('categoryFood')
    case 'social':
      return t('categorySocial')
    case 'arrival':
      return t('categoryArrival')
    case 'people':
      return t('categoryPeople')
    case 'outings':
      return t('categoryOutings')
    case 'everyday':
      return t('categoryEveryday')
    case 'celebrations':
      return t('categoryCelebrations')
    case 'firsts_home':
      return t('categoryFirstsHome')
    default:
      return category
  }
}

export function ageBandFor(daysFrom: number): AgeBand {
  return AGE_BANDS.find((band) => daysFrom >= band.from && daysFrom < band.to) ?? AGE_BANDS[AGE_BANDS.length - 1]
}

export function notesSnippet(notes: string | null | undefined, max = 90): string | null {
  if (!notes?.trim()) return null
  const trimmed = notes.trim().replace(/\s+/g, ' ')
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1).trimEnd()}…`
}

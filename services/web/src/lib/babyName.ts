export type BabyNameFields = {
  name: string
  name_en?: string | null
  name_he?: string | null
}

const HEBREW_SCRIPT = /[\u0590-\u05FF]/

/** Locale-specific baby name with fallback to the canonical ``name``. */
export function displayBabyName(baby: BabyNameFields, lang: string | null | undefined): string {
  const hebrew = Boolean(lang && lang.toLowerCase().startsWith('he'))
  const preferred = hebrew ? baby.name_he : baby.name_en
  const cleaned = preferred?.trim()
  return cleaned || baby.name
}

/** Hebrew script, including niqqud, so a vocalized name can use the Hebrew display font. */
export function hebrewBabyNameClass(name: string): string | undefined {
  return HEBREW_SCRIPT.test(name) ? 'baby-name-he' : undefined
}

export type GenderContext = 'male' | 'female'

/** i18next `context` for a baby's sex; unknown or other falls back to the neutral base key. */
export function genderContext(sex: string | null | undefined): GenderContext | undefined {
  return sex === 'male' || sex === 'female' ? sex : undefined
}

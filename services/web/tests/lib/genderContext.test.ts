import { describe, expect, it } from 'vitest'
import { genderContext } from '../../src/lib/genderContext'

describe('genderContext', () => {
  it('maps known sexes to i18next contexts', () => {
    expect(genderContext('male')).toBe('male')
    expect(genderContext('female')).toBe('female')
  })

  it('falls back to the neutral key otherwise', () => {
    expect(genderContext('other')).toBeUndefined()
    expect(genderContext(null)).toBeUndefined()
    expect(genderContext(undefined)).toBeUndefined()
  })
})

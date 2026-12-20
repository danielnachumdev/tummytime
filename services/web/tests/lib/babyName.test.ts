import { describe, expect, it } from 'vitest'
import { displayBabyName, hebrewBabyNameClass } from '../../src/lib/babyName'

const baby = {
  name: 'Demo Baby',
  name_en: 'Demo Baby',
  name_he: 'תינוק הדגמה',
}

describe('displayBabyName', () => {
  it('picks the English or Hebrew name for the active language', () => {
    expect(displayBabyName(baby, 'en')).toBe('Demo Baby')
    expect(displayBabyName(baby, 'he')).toBe('תינוק הדגמה')
    expect(displayBabyName(baby, 'he-IL')).toBe('תינוק הדגמה')
  })

  it('falls back to the canonical name when a locale name is missing', () => {
    expect(displayBabyName({ name: 'Demo Baby', name_en: null, name_he: null }, 'he')).toBe(
      'Demo Baby',
    )
  })

  it('keeps niqqud on the Hebrew name and marks it for the Hebrew font', () => {
    const vocalized = 'תִּינוֹק'
    expect(displayBabyName({ name: 'Demo Baby', name_en: 'Demo Baby', name_he: vocalized }, 'he')).toBe(
      vocalized,
    )
    expect(hebrewBabyNameClass(vocalized)).toBe('baby-name-he')
    expect(hebrewBabyNameClass('Demo Baby')).toBeUndefined()
  })
})

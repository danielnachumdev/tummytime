import { describe, expect, it } from 'vitest'
import {
  clearAllNikud,
  clearLetterNikud,
  hebrewLetters,
  toggleDagesh,
  toggleShinDot,
  toggleShuruk,
  toggleVowel,
} from '../../src/lib/hebrewNikud'

describe('hebrewNikud', () => {
  it('keeps spaces while splitting letters and existing marks', () => {
    expect(hebrewLetters('תִּינוֹק הדגמה')).toEqual([
      { letter: 'ת', marks: '\u05B4\u05BC' },
      { letter: 'י', marks: '' },
      { letter: 'נ', marks: '' },
      { letter: 'ו', marks: '\u05B9' },
      { letter: 'ק', marks: '' },
      { letter: 'ה', marks: '' },
      { letter: 'ד', marks: '' },
      { letter: 'ג', marks: '' },
      { letter: 'מ', marks: '' },
      { letter: 'ה', marks: '' },
    ])
  })

  it('adds, replaces, and removes a vowel on one letter', () => {
    const withKamatz = toggleVowel('תינוק', 0, '\u05B8')
    expect(withKamatz).toBe('תָינוק')
    expect(toggleVowel(withKamatz, 0, '\u05B7')).toBe('תַינוק')
    expect(toggleVowel(withKamatz, 0, '\u05B8')).toBe('תינוק')
  })

  it('keeps dagesh when a vowel changes, and builds shuruk on vav', () => {
    const pointed = toggleDagesh(toggleVowel('תינוק', 0, '\u05B4'), 0)
    expect(pointed).toBe('תִּינוק')
    expect(toggleShuruk('תינוק', 3)).toBe('תינוּק')
    expect(toggleShuruk('תינוּק', 3)).toBe('תינוק')
  })

  it('sets shin and sin dots and can clear marks', () => {
    expect(toggleShinDot('שלום', 0, 'shin')).toBe('שׁלום')
    expect(toggleShinDot('שׁלום', 0, 'sin')).toBe('שׂלום')
    expect(clearLetterNikud('תָינוק', 0)).toBe('תינוק')
    expect(clearAllNikud('תִּינוֹק')).toBe('תינוק')
  })
})

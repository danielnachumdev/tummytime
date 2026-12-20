const HEBREW_LETTER = /[\u05D0-\u05EA]/
const HEBREW_MARK = /[\u05B0-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/

export const NIKUD_DAGESH = '\u05BC'
export const NIKUD_SHIN_DOT = '\u05C1'
export const NIKUD_SIN_DOT = '\u05C2'

export const NIKUD_VOWELS = [
  { id: 'sheva', mark: '\u05B0' },
  { id: 'hiriq', mark: '\u05B4' },
  { id: 'tsere', mark: '\u05B5' },
  { id: 'segol', mark: '\u05B6' },
  { id: 'patah', mark: '\u05B7' },
  { id: 'kamatz', mark: '\u05B8' },
  { id: 'holam', mark: '\u05B9' },
  { id: 'kubbutz', mark: '\u05BB' },
  { id: 'hatafSegol', mark: '\u05B1' },
  { id: 'hatafPatah', mark: '\u05B2' },
  { id: 'hatafKamatz', mark: '\u05B3' },
] as const

export type NikudVowelId = (typeof NIKUD_VOWELS)[number]['id']

const VOWEL_MARKS = new Set<string>([...NIKUD_VOWELS.map((vowel) => vowel.mark), '\u05BA', '\u05C7'])

export type HebrewNamePart =
  | { kind: 'letter'; letter: string; marks: string }
  | { kind: 'text'; text: string }

export function splitHebrewName(value: string): HebrewNamePart[] {
  const chars = Array.from(value)
  const parts: HebrewNamePart[] = []
  let index = 0
  while (index < chars.length) {
    const char = chars[index]
    if (HEBREW_LETTER.test(char)) {
      let marks = ''
      index += 1
      while (index < chars.length && HEBREW_MARK.test(chars[index])) {
        marks += chars[index]
        index += 1
      }
      parts.push({ kind: 'letter', letter: char, marks })
      continue
    }
    let text = char
    index += 1
    while (index < chars.length && !HEBREW_LETTER.test(chars[index])) {
      text += chars[index]
      index += 1
    }
    parts.push({ kind: 'text', text })
  }
  return parts
}

export function hebrewLetters(value: string): { letter: string; marks: string }[] {
  return splitHebrewName(value).flatMap((part) =>
    part.kind === 'letter' ? [{ letter: part.letter, marks: part.marks }] : [],
  )
}

export function joinHebrewName(parts: HebrewNamePart[]): string {
  return parts.map((part) => (part.kind === 'letter' ? composeLetter(part.letter, part.marks) : part.text)).join('')
}

export function vowelMark(marks: string): string | null {
  return Array.from(marks).find((mark) => VOWEL_MARKS.has(mark)) ?? null
}

export function hasDagesh(marks: string): boolean {
  return marks.includes(NIKUD_DAGESH)
}

export function shinDot(marks: string): 'shin' | 'sin' | null {
  if (marks.includes(NIKUD_SHIN_DOT)) return 'shin'
  if (marks.includes(NIKUD_SIN_DOT)) return 'sin'
  return null
}

export function isShuruk(letter: string, marks: string): boolean {
  return letter === 'ו' && hasDagesh(marks) && vowelMark(marks) == null
}

function composeLetter(letter: string, marks: string): string {
  const chars = Array.from(marks)
  const managed = new Set<string>([...VOWEL_MARKS, NIKUD_DAGESH, NIKUD_SHIN_DOT, NIKUD_SIN_DOT])
  const vowel = chars.find((mark) => VOWEL_MARKS.has(mark)) ?? ''
  const rest = chars.filter((mark) => !managed.has(mark)).join('')
  let next = letter
  if (letter === 'ש') {
    if (chars.includes(NIKUD_SHIN_DOT)) next += NIKUD_SHIN_DOT
    else if (chars.includes(NIKUD_SIN_DOT)) next += NIKUD_SIN_DOT
  }
  if (chars.includes(NIKUD_DAGESH)) next += NIKUD_DAGESH
  next += vowel
  next += rest
  return next
}

function replaceLetter(value: string, letterIndex: number, update: (letter: string, marks: string) => string): string {
  const parts = splitHebrewName(value)
  let seen = -1
  const next = parts.map((part) => {
    if (part.kind !== 'letter') return part
    seen += 1
    if (seen !== letterIndex) return part
    return { ...part, marks: update(part.letter, part.marks) }
  })
  return joinHebrewName(next)
}

function withoutVowels(marks: string): string {
  return Array.from(marks)
    .filter((mark) => !VOWEL_MARKS.has(mark))
    .join('')
}

export function toggleVowel(value: string, letterIndex: number, mark: string): string {
  return replaceLetter(value, letterIndex, (_letter, marks) => {
    const current = vowelMark(marks)
    const kept = withoutVowels(marks)
    return current === mark ? kept : `${kept}${mark}`
  })
}

export function toggleDagesh(value: string, letterIndex: number): string {
  return replaceLetter(value, letterIndex, (_letter, marks) =>
    marks.includes(NIKUD_DAGESH) ? marks.replaceAll(NIKUD_DAGESH, '') : `${marks}${NIKUD_DAGESH}`,
  )
}

export function toggleShuruk(value: string, letterIndex: number): string {
  return replaceLetter(value, letterIndex, (letter, marks) => {
    if (letter !== 'ו') return marks
    if (isShuruk(letter, marks)) return marks.replaceAll(NIKUD_DAGESH, '')
    return `${withoutVowels(marks).replaceAll(NIKUD_DAGESH, '')}${NIKUD_DAGESH}`
  })
}

export function toggleShinDot(value: string, letterIndex: number, dot: 'shin' | 'sin'): string {
  const mark = dot === 'shin' ? NIKUD_SHIN_DOT : NIKUD_SIN_DOT
  const other = dot === 'shin' ? NIKUD_SIN_DOT : NIKUD_SHIN_DOT
  return replaceLetter(value, letterIndex, (letter, marks) => {
    if (letter !== 'ש') return marks
    const cleared = marks.replaceAll(NIKUD_SHIN_DOT, '').replaceAll(NIKUD_SIN_DOT, '')
    return marks.includes(mark) && !marks.includes(other) ? cleared : `${cleared}${mark}`
  })
}

export function clearLetterNikud(value: string, letterIndex: number): string {
  return replaceLetter(value, letterIndex, () => '')
}

export function clearAllNikud(value: string): string {
  return joinHebrewName(
    splitHebrewName(value).map((part) => (part.kind === 'letter' ? { ...part, marks: '' } : part)),
  )
}

export function previewLetter(letter: string, marks: string): string {
  return composeLetter(letter, marks)
}

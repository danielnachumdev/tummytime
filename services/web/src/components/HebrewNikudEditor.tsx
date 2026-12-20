import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  NIKUD_DAGESH,
  NIKUD_VOWELS,
  clearAllNikud,
  clearLetterNikud,
  hasDagesh,
  hebrewLetters,
  isShuruk,
  previewLetter,
  shinDot,
  toggleDagesh,
  toggleShinDot,
  toggleShuruk,
  toggleVowel,
  vowelMark,
  type NikudVowelId,
} from '../lib/hebrewNikud'
import { Button } from './Button'
import './HebrewNikudEditor.css'

const VOWEL_LABEL: Record<NikudVowelId, string> = {
  sheva: 'nikudSheva',
  hiriq: 'nikudHiriq',
  tsere: 'nikudTsere',
  segol: 'nikudSegol',
  patah: 'nikudPatah',
  kamatz: 'nikudKamatz',
  holam: 'nikudHolam',
  kubbutz: 'nikudKubbutz',
  hatafSegol: 'nikudHatafSegol',
  hatafPatah: 'nikudHatafPatah',
  hatafKamatz: 'nikudHatafKamatz',
}

const PRIMARY_VOWELS = NIKUD_VOWELS.filter((vowel) => !vowel.id.startsWith('hataf'))
const HATAF_VOWELS = NIKUD_VOWELS.filter((vowel) => vowel.id.startsWith('hataf'))

type Props = {
  value: string
  onChange: (value: string) => void
}

export function HebrewNikudEditor({ value, onChange }: Props) {
  const { t } = useTranslation()
  const letters = hebrewLetters(value)
  const [selected, setSelected] = useState(0)
  const previousCount = useRef(0)

  useEffect(() => {
    if (letters.length === 0) {
      previousCount.current = 0
      setSelected(0)
      return
    }
    if (letters.length > previousCount.current) setSelected(letters.length - 1)
    else setSelected((current) => Math.min(current, letters.length - 1))
    previousCount.current = letters.length
  }, [letters.length])

  if (letters.length === 0) {
    return <p className="field-hint">{t('nikudEmpty')}</p>
  }

  const current = letters[Math.min(selected, letters.length - 1)]
  const currentVowel = vowelMark(current.marks)
  const dageshOn = hasDagesh(current.marks)
  const shurukOn = isShuruk(current.letter, current.marks)
  const dot = shinDot(current.marks)

  function apply(next: string) {
    onChange(next)
  }

  return (
    <div className="nikud-editor">
      <div className="nikud-editor-head">
        <p className="nikud-editor-title">{t('nikudTitle')}</p>
        <p className="field-hint">{t('nikudHint')}</p>
      </div>
      <p className="nikud-preview baby-name-he" dir="rtl" lang="he">
        {value}
      </p>
      <div className="nikud-letters" dir="rtl" role="listbox" aria-label={t('nikudLetters')}>
        {letters.map((item, index) => {
          const shown = previewLetter(item.letter, item.marks)
          const active = index === selected
          return (
            <button
              key={`${index}-${shown}`}
              type="button"
              role="option"
              aria-selected={active}
              className={active ? 'nikud-letter is-selected' : 'nikud-letter'}
              onClick={() => setSelected(index)}
            >
              <span className="baby-name-he" lang="he">
                {shown}
              </span>
            </button>
          )
        })}
      </div>
      <div className="nikud-marks" role="group" aria-label={t('nikudMarks', { letter: current.letter })}>
        {PRIMARY_VOWELS.map((vowel) => (
          <MarkButton
            key={vowel.id}
            label={t(VOWEL_LABEL[vowel.id])}
            preview={previewLetter(current.letter, `${withoutManagedVowel(current.marks)}${vowel.mark}`)}
            pressed={currentVowel === vowel.mark}
            onClick={() => apply(toggleVowel(value, selected, vowel.mark))}
          />
        ))}
        {current.letter === 'ו' && (
          <MarkButton
            label={t('nikudShuruk')}
            preview={previewLetter('ו', NIKUD_DAGESH)}
            pressed={shurukOn}
            onClick={() => apply(toggleShuruk(value, selected))}
          />
        )}
        <MarkButton
          label={t('nikudDagesh')}
          preview={previewLetter(current.letter, withDagesh(current.marks))}
          pressed={dageshOn}
          onClick={() => apply(toggleDagesh(value, selected))}
        />
        {current.letter === 'ש' && (
          <>
            <MarkButton
              label={t('nikudShinDot')}
              preview={previewLetter('ש', '\u05C1')}
              pressed={dot === 'shin'}
              onClick={() => apply(toggleShinDot(value, selected, 'shin'))}
            />
            <MarkButton
              label={t('nikudSinDot')}
              preview={previewLetter('ש', '\u05C2')}
              pressed={dot === 'sin'}
              onClick={() => apply(toggleShinDot(value, selected, 'sin'))}
            />
          </>
        )}
      </div>
      <div className="nikud-marks nikud-marks-more" role="group" aria-label={t('nikudReduced')}>
        {HATAF_VOWELS.map((vowel) => (
          <MarkButton
            key={vowel.id}
            label={t(VOWEL_LABEL[vowel.id])}
            preview={previewLetter(current.letter, `${withoutManagedVowel(current.marks)}${vowel.mark}`)}
            pressed={currentVowel === vowel.mark}
            onClick={() => apply(toggleVowel(value, selected, vowel.mark))}
          />
        ))}
      </div>
      <div className="nikud-actions">
        <Button type="button" size="sm" variant="ghost" onClick={() => apply(clearLetterNikud(value, selected))}>
          {t('nikudClearLetter')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => apply(clearAllNikud(value))}>
          {t('nikudClearAll')}
        </Button>
      </div>
    </div>
  )
}

function MarkButton({
  label,
  preview,
  pressed,
  onClick,
}: {
  label: string
  preview: string
  pressed: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={pressed ? 'nikud-mark is-selected' : 'nikud-mark'}
      aria-pressed={pressed}
      aria-label={label}
      onClick={onClick}
    >
      <span className="nikud-mark-glyph baby-name-he" lang="he" aria-hidden="true">
        {preview}
      </span>
      <span className="nikud-mark-label">{label}</span>
    </button>
  )
}

function withoutManagedVowel(marks: string): string {
  const vowels = new Set<string>([...NIKUD_VOWELS.map((vowel) => vowel.mark), '\u05BA', '\u05C7'])
  return Array.from(marks)
    .filter((mark) => !vowels.has(mark))
    .join('')
}

function withDagesh(marks: string): string {
  return marks.includes(NIKUD_DAGESH) ? marks : `${marks}${NIKUD_DAGESH}`
}

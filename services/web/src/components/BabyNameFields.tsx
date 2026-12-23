import { useId, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldError, FieldLabel, FieldRow, TextField } from './Field'
import { HebrewNikudEditor } from './HebrewNikudEditor'

type Props = {
  nameEn: string
  nameHe: string
  onNameEn: (value: string) => void
  onNameHe: (value: string) => void
  /** Group the two inputs under a required "Baby name" legend (add form). */
  required?: boolean
  error?: ReactNode
  nameEnRef?: Ref<HTMLInputElement>
}

export function BabyNameFields({ nameEn, nameHe, onNameEn, onNameHe, required, error, nameEnRef }: Props) {
  const { t } = useTranslation()
  const groupId = useId()
  const hintId = `${groupId}-hint`
  const errorId = `${groupId}-error`
  const hasError = error != null && error !== false && error !== ''
  const inputAria = {
    'aria-invalid': hasError || undefined,
    'aria-describedby': hasError ? errorId : undefined,
  }
  const inputs = (
    <FieldRow>
      <TextField
        ref={nameEnRef}
        label={t('babyNameEn')}
        value={nameEn}
        onChange={(e) => onNameEn(e.target.value)}
        autoComplete="off"
        dir="ltr"
        {...inputAria}
      />
      <TextField
        label={t('babyNameHe')}
        value={nameHe}
        onChange={(e) => onNameHe(e.target.value)}
        autoComplete="off"
        dir="rtl"
        lang="he"
        className="input baby-name-he"
        spellCheck={false}
        {...inputAria}
      />
    </FieldRow>
  )
  if (!required) {
    return (
      <>
        {inputs}
        <HebrewNikudEditor value={nameHe} onChange={onNameHe} />
        <p className="field-hint">{t('babyNameHint')}</p>
      </>
    )
  }
  return (
    <fieldset className="field-group" aria-describedby={hintId}>
      <FieldLabel as="legend" required>
        {t('babyName')}
      </FieldLabel>
      <p className="field-hint" id={hintId}>
        {t('babyNameEitherHint')}
      </p>
      {inputs}
      {hasError && <FieldError id={errorId}>{error}</FieldError>}
      <HebrewNikudEditor value={nameHe} onChange={onNameHe} />
      <p className="field-hint">{t('babyNameLanguageHint')}</p>
    </fieldset>
  )
}

export function canonicalBabyName(nameEn: string, nameHe: string): string {
  return nameEn.trim() || nameHe.trim()
}

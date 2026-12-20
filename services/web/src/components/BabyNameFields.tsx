import { useTranslation } from 'react-i18next'
import { FieldRow, TextField } from './Field'
import { HebrewNikudEditor } from './HebrewNikudEditor'

type Props = {
  nameEn: string
  nameHe: string
  onNameEn: (value: string) => void
  onNameHe: (value: string) => void
}

export function BabyNameFields({ nameEn, nameHe, onNameEn, onNameHe }: Props) {
  const { t } = useTranslation()
  return (
    <>
      <FieldRow>
        <TextField
          label={t('babyNameEn')}
          value={nameEn}
          onChange={(e) => onNameEn(e.target.value)}
          autoComplete="off"
          dir="ltr"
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
        />
      </FieldRow>
      <HebrewNikudEditor value={nameHe} onChange={onNameHe} />
      <p className="field-hint">{t('babyNameHint')}</p>
    </>
  )
}

export function canonicalBabyName(nameEn: string, nameHe: string): string {
  return nameEn.trim() || nameHe.trim()
}

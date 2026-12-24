import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Baby } from '../api'
import { BabyAvatarField } from './BabyAvatarField'
import { BabyNameFields, canonicalBabyName } from './BabyNameFields'
import { Button } from './Button'
import { Disclosure } from './Disclosure'
import { FieldRow, SelectField, TextField } from './Field'
import { errorMessage, Notice } from './Feedback'
import { useTransferProgress } from '../hooks/useTransferProgress'

type FieldErrors = { name?: string; birthDate?: string }

/** Birth stats are positive decimals; drop sign and exponent characters from typing or paste. */
function unsignedDecimal(value: string): string {
  return value.replace(/[^\d.]/g, '')
}

function blockSignKeys(e: KeyboardEvent<HTMLInputElement>) {
  if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault()
}

function positiveOrNull(value: string): number | null {
  const n = Number(value)
  return value && Number.isFinite(n) && n > 0 ? n : null
}

export function AddBabyForm({ onCreated }: { onCreated: (baby: Baby) => void | Promise<void> }) {
  const { t } = useTranslation()
  const [nameEn, setNameEn] = useState('')
  const [nameHe, setNameHe] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [sex, setSex] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [birthWeight, setBirthWeight] = useState('')
  const [birthHeight, setBirthHeight] = useState('')
  const [birthHead, setBirthHead] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const birthDateRef = useRef<HTMLInputElement>(null)
  const transfer = useTransferProgress()
  const today = new Date().toISOString().slice(0, 10)

  function validate(): FieldErrors {
    const next: FieldErrors = {}
    if (!canonicalBabyName(nameEn, nameHe)) next.name = t('babyNameRequired')
    if (!birthDate) next.birthDate = t('birthDateRequired')
    else if (birthDate > today) next.birthDate = t('birthDateFuture')
    return next
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const nextErrors = validate()
    setFieldErrors(nextErrors)
    if (nextErrors.name) {
      nameRef.current?.focus()
      return
    }
    if (nextErrors.birthDate) {
      birthDateRef.current?.focus()
      return
    }
    setBusy(true)
    try {
      let baby = await api.createBaby({
        name: canonicalBabyName(nameEn, nameHe),
        name_en: nameEn.trim() || null,
        name_he: nameHe.trim() || null,
        birth_date: birthDate,
        sex: sex || null,
        birth_weight_kg: positiveOrNull(birthWeight),
        birth_height_cm: positiveOrNull(birthHeight),
        birth_head_cm: positiveOrNull(birthHead),
      })
      if (avatarFile) {
        baby = await api.uploadBabyAvatar(baby.id, avatarFile, {
          onProgress: transfer.onProgress,
        })
      }
      setNameEn('')
      setNameHe('')
      setBirthDate('')
      setSex('')
      setAvatarFile(null)
      setBirthWeight('')
      setBirthHeight('')
      setBirthHead('')
      await onCreated(baby)
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      transfer.clearProgress()
      setBusy(false)
    }
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <BabyAvatarField
        name={canonicalBabyName(nameEn, nameHe)}
        sex={sex || null}
        pendingFile={avatarFile}
        onPendingFileChange={setAvatarFile}
        busy={busy}
        progress={transfer.progress}
        optional
      />
      <BabyNameFields
        nameEn={nameEn}
        nameHe={nameHe}
        onNameEn={(value) => {
          setNameEn(value)
          if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
        }}
        onNameHe={(value) => {
          setNameHe(value)
          if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
        }}
        required
        error={fieldErrors.name}
        nameEnRef={nameRef}
      />
      <FieldRow>
        <TextField
          ref={birthDateRef}
          label={t('birthDate')}
          type="date"
          max={today}
          value={birthDate}
          onChange={(e) => {
            setBirthDate(e.target.value)
            if (fieldErrors.birthDate) setFieldErrors((prev) => ({ ...prev, birthDate: undefined }))
          }}
          required
          error={fieldErrors.birthDate}
        />
        <SelectField label={t('sex')} value={sex} onChange={(e) => setSex(e.target.value)} optional>
          <option value="">{t('sexNotSet')}</option>
          <option value="female">{t('female')}</option>
          <option value="male">{t('male')}</option>
        </SelectField>
      </FieldRow>
      <Disclosure
        label={
          <>
            {t('addBirthDetails')} <span className="field-optional">{t('fieldOptional')}</span>
          </>
        }
        meta={t('addBirthDetailsHint')}
        icon="scale"
      >
        <FieldRow>
          <TextField
            label={t('birthWeightKg')}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={birthWeight}
            onChange={(e) => setBirthWeight(unsignedDecimal(e.target.value))}
            onKeyDown={blockSignKeys}
            optional
          />
          <TextField
            label={t('birthHeightCm')}
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            value={birthHeight}
            onChange={(e) => setBirthHeight(unsignedDecimal(e.target.value))}
            onKeyDown={blockSignKeys}
            optional
          />
        </FieldRow>
        <TextField
          label={t('birthHeadCm')}
          type="number"
          inputMode="decimal"
          step="0.1"
          min="0"
          value={birthHead}
          onChange={(e) => setBirthHead(unsignedDecimal(e.target.value))}
          onKeyDown={blockSignKeys}
          optional
        />
      </Disclosure>
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="primary" type="submit" icon="plus" busy={busy}>
        {t('addBaby')}
      </Button>
    </form>
  )
}

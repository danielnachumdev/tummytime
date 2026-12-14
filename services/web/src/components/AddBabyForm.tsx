import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Baby } from '../api'
import { BabyAvatarField } from './BabyAvatarField'
import { Button } from './Button'
import { FieldRow, SelectField, TextField } from './Field'
import { errorMessage, Notice } from './Feedback'

export function AddBabyForm({ onCreated }: { onCreated: (baby: Baby) => void | Promise<void> }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [sex, setSex] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const today = new Date().toISOString().slice(0, 10)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      let baby = await api.createBaby({ name, birth_date: birthDate, sex: sex || null })
      if (avatarFile) {
        baby = await api.uploadBabyAvatar(baby.id, avatarFile)
      }
      setName('')
      setBirthDate('')
      setSex('')
      setAvatarFile(null)
      await onCreated(baby)
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <BabyAvatarField
        name={name}
        pendingFile={avatarFile}
        onPendingFileChange={setAvatarFile}
        busy={busy}
      />
      <TextField
        label={t('babyName')}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
        required
      />
      <FieldRow>
        <TextField
          label={t('birthDate')}
          type="date"
          max={today}
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          required
        />
        <SelectField label={t('sex')} value={sex} onChange={(e) => setSex(e.target.value)}>
          <option value="">{t('other')}</option>
          <option value="female">{t('female')}</option>
          <option value="male">{t('male')}</option>
        </SelectField>
      </FieldRow>
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="primary" type="submit" icon="plus" busy={busy}>
        {t('addBaby')}
      </Button>
    </form>
  )
}

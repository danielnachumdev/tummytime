import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Baby } from '../api'
import { BabyNameFields, canonicalBabyName } from './BabyNameFields'
import { Button } from './Button'
import { errorMessage, Notice } from './Feedback'

type Props = {
  baby: Baby
  onSaved: (baby: Baby) => void | Promise<void>
  onCancel: () => void
}

export function EditBabyNamesForm({ baby, onSaved, onCancel }: Props) {
  const { t } = useTranslation()
  const [nameEn, setNameEn] = useState(baby.name_en ?? baby.name)
  const [nameHe, setNameHe] = useState(baby.name_he ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const name = canonicalBabyName(nameEn, nameHe)
    if (!name) {
      setError(t('babyNameRequired'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const updated = await api.updateBaby(baby.id, {
        name,
        name_en: nameEn.trim() || null,
        name_he: nameHe.trim() || null,
      })
      await onSaved(updated)
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form baby-detail-names-editor" onSubmit={(e) => void onSubmit(e)}>
      <BabyNameFields nameEn={nameEn} nameHe={nameHe} onNameEn={setNameEn} onNameHe={setNameHe} />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="form-actions">
        <Button variant="primary" type="submit" busy={busy}>
          {t('saveBabyNames')}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}

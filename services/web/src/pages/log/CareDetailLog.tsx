import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { Button } from '../../components/Button'
import { CareEventFields } from '../../components/CareEventFields'
import { errorMessage, Notice } from '../../components/Feedback'
import { SelectField, TextField } from '../../components/Field'
import { useToast } from '../../components/Toast'
import {
  careDetailReady,
  detailsPayload,
  EMPTY_CARE_DETAILS,
  type CareDetailDraft,
} from '../../lib/careEventDetails'
import { CARE_KINDS, type CareKind } from '../../lib/careKinds'
import { datetimeLocalToIso, toDatetimeLocalValue } from '../../lib/format'

const DETAIL_KINDS = CARE_KINDS.filter((row) => !row.quick)

type Props = {
  babyId: number
  recordedAt?: string
  onSaved: () => Promise<void> | void
}

export function CareDetailLog({ babyId, recordedAt, onSaved }: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const [kind, setKind] = useState<CareKind>('diaper_dry')
  const [draft, setDraft] = useState<CareDetailDraft>(EMPTY_CARE_DETAILS)
  const [when, setWhen] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!careDetailReady(kind, draft)) return
    setSaving(true)
    setError('')
    try {
      await api.createEvent(babyId, {
        kind,
        recorded_at: recordedAt || (when ? datetimeLocalToIso(when) : undefined),
        ...detailsPayload(kind, draft),
      })
      setDraft(EMPTY_CARE_DETAILS)
      await onSaved()
      toast({
        message: t('loggedKind', {
          kind: t(CARE_KINDS.find((row) => row.kind === kind)!.labelKey),
        }),
      })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="form" onSubmit={(e) => void onSubmit(e)}>
      {error && <Notice tone="error">{error}</Notice>}
      <SelectField
        label={t('kind')}
        value={kind}
        onChange={(e) => {
          setKind(e.target.value as CareKind)
          setDraft(EMPTY_CARE_DETAILS)
          setError('')
        }}
      >
        {DETAIL_KINDS.map((row) => (
          <option key={row.kind} value={row.kind}>
            {t(row.labelKey)}
          </option>
        ))}
        <option value="feed_bottle">{t('feedBottle')}</option>
        <option value="feed_left">{t('feedLeft')}</option>
        <option value="feed_right">{t('feedRight')}</option>
      </SelectField>
      <CareEventFields kind={kind} draft={draft} onChange={setDraft} />
      {!recordedAt && (
        <TextField
          label={t('recordedAt')}
          type="datetime-local"
          value={when || toDatetimeLocalValue()}
          onChange={(e) => setWhen(e.target.value)}
        />
      )}
      <div className="form-actions">
        <Button type="submit" icon="plus" busy={saving} disabled={!careDetailReady(kind, draft)}>
          {t('logDetails')}
        </Button>
      </div>
    </form>
  )
}

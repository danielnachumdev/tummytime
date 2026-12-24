import { useEffect, useState, type FormEvent } from 'react'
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
import { CARE_KINDS, isFeedKind, type CareKind } from '../../lib/careKinds'
import { datetimeLocalToIso, toDatetimeLocalValue } from '../../lib/format'

type Props = {
  babyId: number
  recordedAt?: string
  initialKind?: CareKind
  onSaved: () => Promise<void> | void
}

export function CareDetailLog({ babyId, recordedAt, initialKind, onSaved }: Props) {
  const { t } = useTranslation()
  const toast = useToast()
  const [kind, setKind] = useState<CareKind>(initialKind ?? 'diaper_dry')
  const [draft, setDraft] = useState<CareDetailDraft>(EMPTY_CARE_DETAILS)
  const [when, setWhen] = useState('')
  const [duration, setDuration] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!initialKind) return
    setKind(initialKind)
    setDraft(EMPTY_CARE_DETAILS)
    setDuration('')
    setError('')
  }, [initialKind])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!careDetailReady(kind, draft)) return
    const durationRaw = duration.trim()
    const durationSeconds =
      durationRaw === '' ? null : Math.max(0, Math.round(Number(durationRaw)))
    if (durationRaw !== '' && (durationSeconds == null || Number.isNaN(durationSeconds))) return
    setSaving(true)
    setError('')
    try {
      await api.createEvent(babyId, {
        kind,
        recorded_at: recordedAt || (when ? datetimeLocalToIso(when) : undefined),
        ...(isFeedKind(kind) && durationSeconds != null ? { duration_seconds: durationSeconds } : {}),
        ...detailsPayload(kind, draft),
      })
      setDraft(EMPTY_CARE_DETAILS)
      setDuration('')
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
          setDuration('')
          setError('')
        }}
      >
        {CARE_KINDS.map((row) => (
          <option key={row.kind} value={row.kind}>
            {t(row.labelKey)}
          </option>
        ))}
      </SelectField>
      <CareEventFields kind={kind} draft={draft} onChange={setDraft} />
      {isFeedKind(kind) && (
        <TextField
          label={t('durationSeconds')}
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          hint={t('durationSecondsHint')}
        />
      )}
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

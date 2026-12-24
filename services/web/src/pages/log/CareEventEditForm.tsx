import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEvent } from '../../api'
import { Button } from '../../components/Button'
import { CareEventFields } from '../../components/CareEventFields'
import { SelectField, TextAreaField, TextField } from '../../components/Field'
import {
  careDetailReady,
  detailsPayload,
  draftFromEvent,
  EMPTY_CARE_DETAILS,
  type CareDetailDraft,
} from '../../lib/careEventDetails'
import { CARE_KINDS, careKindMeta, type CareKind } from '../../lib/careKinds'
import { datetimeLocalToIso, parseApiDate, toDatetimeLocalValue } from '../../lib/format'

export type CareEventPatch = {
  kind: CareKind
  recorded_at: string
  duration_seconds: number | null
  notes: string | null
  amount: number | null
  amount_unit: string | null
  label: string | null
  detail: string | null
  milk_kind: 'formula' | 'expressed' | null
  start_side: 'left' | 'right' | null
}

type Props = {
  event: CareEvent
  onSave: (event: CareEvent, patch: CareEventPatch) => Promise<void> | void
  onCancel: () => void
}

export function CareEventEditForm({ event, onSave, onCancel }: Props) {
  const { t } = useTranslation()
  const meta = careKindMeta(event.kind)
  const [kind, setKind] = useState<CareKind>((meta?.kind ?? 'sleep') as CareKind)
  const [recordedAt, setRecordedAt] = useState(toDatetimeLocalValue(parseApiDate(event.recorded_at)))
  const [duration, setDuration] = useState(
    event.duration_seconds != null ? String(event.duration_seconds) : '',
  )
  const [notes, setNotes] = useState(event.notes ?? '')
  const [details, setDetails] = useState<CareDetailDraft>(
    event ? draftFromEvent(event) : EMPTY_CARE_DETAILS,
  )
  const [saving, setSaving] = useState(false)

  async function save() {
    const durationRaw = duration.trim()
    const duration_seconds =
      durationRaw === '' ? null : Math.max(0, Math.round(Number(durationRaw)))
    if (durationRaw !== '' && Number.isNaN(duration_seconds)) return
    if (!careDetailReady(kind, details)) return
    setSaving(true)
    try {
      await onSave(event, {
        kind,
        recorded_at: datetimeLocalToIso(recordedAt),
        duration_seconds,
        notes: notes.trim() || null,
        ...detailsPayload(kind, details),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="diary-event-edit"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <SelectField label={t('kind')} value={kind} onChange={(e) => setKind(e.target.value as CareKind)}>
        {CARE_KINDS.map((row) => (
          <option key={row.kind} value={row.kind}>
            {t(row.labelKey)}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('recordedAt')}
        type="datetime-local"
        value={recordedAt}
        onChange={(e) => setRecordedAt(e.target.value)}
        required
      />
      <TextField
        label={t('durationSeconds')}
        type="number"
        min={0}
        step={1}
        value={duration}
        onChange={(e) => setDuration(e.target.value)}
        hint={t('durationSecondsHint')}
      />
      <CareEventFields kind={kind} draft={details} onChange={setDetails} />
      <TextAreaField
        label={t('notes')}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
      />
      <div className="form-actions">
        <Button type="submit" icon="check" disabled={saving || !careDetailReady(kind, details)}>
          {t('save')}
        </Button>
        <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}

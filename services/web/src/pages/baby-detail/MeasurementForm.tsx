import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/Button'
import { FieldRow, TextField } from '../../components/Field'

export type MeasurementFormProps = {
  weight: string
  height: string
  head: string
  notes: string
  recordedDate: string
  recordedTime: string
  saving: boolean
  submitLabel: string
  submitIcon: 'plus' | 'check'
  formId?: string
  formClassName: string
  onWeight: (value: string) => void
  onHeight: (value: string) => void
  onHead: (value: string) => void
  onNotes: (value: string) => void
  onRecordedDate: (value: string) => void
  onRecordedTime: (value: string) => void
  onSubmit: (e: FormEvent) => void
  onCancel: () => void
}

export function MeasurementForm({
  weight,
  height,
  head,
  notes,
  recordedDate,
  recordedTime,
  saving,
  submitLabel,
  submitIcon,
  formId,
  formClassName,
  onWeight,
  onHeight,
  onHead,
  onNotes,
  onRecordedDate,
  onRecordedTime,
  onSubmit,
  onCancel,
}: MeasurementFormProps) {
  const { t } = useTranslation()
  return (
    <form id={formId} className={formClassName} onSubmit={onSubmit}>
      <FieldRow>
        <TextField
          label={t('weightKg')}
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={weight}
          onChange={(e) => onWeight(e.target.value)}
        />
        <TextField
          label={t('heightCm')}
          type="number"
          inputMode="decimal"
          step="0.1"
          min="0"
          value={height}
          onChange={(e) => onHeight(e.target.value)}
        />
      </FieldRow>
      <TextField
        label={t('headCm')}
        type="number"
        inputMode="decimal"
        step="0.1"
        min="0"
        value={head}
        onChange={(e) => onHead(e.target.value)}
      />
      <FieldRow>
        <TextField
          label={t('measurementDate')}
          type="date"
          required
          value={recordedDate}
          onChange={(e) => onRecordedDate(e.target.value)}
        />
        <TextField
          label={t('measurementTime')}
          type="time"
          value={recordedTime}
          onChange={(e) => onRecordedTime(e.target.value)}
          hint={t('measurementTimeHint')}
        />
      </FieldRow>
      <TextField label={t('notes')} value={notes} onChange={(e) => onNotes(e.target.value)} />
      <div className="form-actions">
        <Button
          variant="primary"
          type="submit"
          icon={submitIcon}
          busy={saving}
          disabled={!weight && !height && !head}
        >
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}

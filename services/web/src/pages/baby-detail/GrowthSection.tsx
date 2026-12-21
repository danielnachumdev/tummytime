import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Measurement } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { StatGrid, StatTile } from '../../components/StatTile'
import { formatDate } from '../../lib/format'
import { MeasurementForm } from './MeasurementForm'

const MEASUREMENT_HISTORY_PREVIEW = 3

type Props = {
  lang: string
  measurements: Measurement[]
  latest: { weight?: Measurement; height?: Measurement; head?: Measurement }
  measureFormOpen: boolean
  showAllMeasurements: boolean
  editingId: number | null
  weight: string
  height: string
  head: string
  notes: string
  recordedDate: string
  recordedTime: string
  saving: boolean
  onOpenAdd: () => void
  onMeasure: (e: FormEvent) => void
  onResetMeasureForm: () => void
  onStartEdit: (m: Measurement) => void
  onRemove: (m: Measurement) => void
  onToggleShowAll: () => void
  onWeight: (value: string) => void
  onHeight: (value: string) => void
  onHead: (value: string) => void
  onNotes: (value: string) => void
  onRecordedDate: (value: string) => void
  onRecordedTime: (value: string) => void
}

export function GrowthSection({
  lang,
  measurements,
  latest,
  measureFormOpen,
  showAllMeasurements,
  editingId,
  weight,
  height,
  head,
  notes,
  recordedDate,
  recordedTime,
  saving,
  onOpenAdd,
  onMeasure,
  onResetMeasureForm,
  onStartEdit,
  onRemove,
  onToggleShowAll,
  onWeight,
  onHeight,
  onHead,
  onNotes,
  onRecordedDate,
  onRecordedTime,
}: Props) {
  const { t } = useTranslation()
  const visibleMeasurements = showAllMeasurements
    ? measurements
    : measurements.slice(0, MEASUREMENT_HISTORY_PREVIEW)
  const hasHiddenMeasurements = measurements.length > MEASUREMENT_HISTORY_PREVIEW
  const formProps = {
    weight,
    height,
    head,
    notes,
    recordedDate,
    recordedTime,
    saving,
    onWeight,
    onHeight,
    onHead,
    onNotes,
    onRecordedDate,
    onRecordedTime,
    onSubmit: onMeasure,
    onCancel: onResetMeasureForm,
  }

  return (
    <Section title={t('growth')} icon="sprout" id="growth">
      <StatGrid>
        <StatTile
          icon="scale"
          label={t('weight')}
          value={latest.weight ? `${latest.weight.weight_kg} ${t('unitKg')}` : '—'}
          meta={
            latest.weight?.weight_percentile != null
              ? t('percentileShort', { value: Math.round(latest.weight.weight_percentile) })
              : undefined
          }
        />
        <StatTile
          icon="sprout"
          label={t('height')}
          value={latest.height ? `${latest.height.height_cm} ${t('unitCm')}` : '—'}
          meta={
            latest.height?.height_percentile != null
              ? t('percentileShort', { value: Math.round(latest.height.height_percentile) })
              : undefined
          }
        />
        <StatTile
          icon="baby"
          label={t('head')}
          value={latest.head?.head_cm != null ? `${latest.head.head_cm} ${t('unitCm')}` : '—'}
        />
      </StatGrid>

      {!measureFormOpen ? (
        <div className="form-actions">
          <Button type="button" variant="secondary" icon="plus" onClick={onOpenAdd}>
            {t('addMeasurement')}
          </Button>
        </div>
      ) : (
        <MeasurementForm
          {...formProps}
          submitLabel={t('addMeasurement')}
          submitIcon="plus"
          formClassName="form inline-form"
        />
      )}

      {measurements.length > 0 && (
        <>
          <List label={t('measurementHistory')}>
            {visibleMeasurements.map((m) => {
              const isEditing = editingId === m.id
              return (
                <ListRow
                  key={m.id}
                  icon="scale"
                  title={[
                    m.weight_kg != null ? `${m.weight_kg} ${t('unitKg')}` : null,
                    m.height_cm != null ? `${m.height_cm} ${t('unitCm')}` : null,
                    m.head_cm != null ? `${t('headShort')} ${m.head_cm} ${t('unitCm')}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={[formatDate(m.recorded_at, lang), m.notes].filter(Boolean).join(' · ')}
                  trailing={
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="edit"
                        iconOnly
                        aria-label={t('edit')}
                        title={t('edit')}
                        onClick={() => (isEditing ? onResetMeasureForm() : onStartEdit(m))}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        iconOnly
                        aria-label={t('delete')}
                        title={t('delete')}
                        onClick={() => onRemove(m)}
                      />
                    </>
                  }
                  below={
                    isEditing ? (
                      <MeasurementForm
                        {...formProps}
                        formId={`measurement-${m.id}`}
                        submitLabel={t('saveMeasurement')}
                        submitIcon="check"
                        formClassName="form inline-form inline-edit-form"
                      />
                    ) : undefined
                  }
                >
                  {(m.weight_percentile != null || m.height_percentile != null) && (
                    <span className="measure-badges">
                      {m.weight_percentile != null && (
                        <Badge variant="tag" tone="brand">
                          {t('weightShort')}{' '}
                          {t('percentileShort', { value: Math.round(m.weight_percentile) })}
                        </Badge>
                      )}
                      {m.height_percentile != null && (
                        <Badge variant="tag" tone="brand">
                          {t('heightShort')}{' '}
                          {t('percentileShort', { value: Math.round(m.height_percentile) })}
                        </Badge>
                      )}
                    </span>
                  )}
                </ListRow>
              )
            })}
          </List>
          {hasHiddenMeasurements && (
            <div className="form-actions">
              <Button type="button" variant="ghost" size="sm" onClick={onToggleShowAll}>
                {showAllMeasurements ? t('showFewerMeasurements') : t('showAllMeasurements')}
              </Button>
            </div>
          )}
        </>
      )}
    </Section>
  )
}

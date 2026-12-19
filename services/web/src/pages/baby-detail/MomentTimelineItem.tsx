import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Milestone } from '../../api'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { ageDaysAt, formatAge, formatDate } from '../../lib/format'
import { notesSnippet } from './catalogLabels'
import { MilestoneMediaGallery } from './MilestoneMediaGallery'

type Props = {
  babyId: number
  birthDate: string
  lang: string
  milestone: Milestone
  focused: boolean
  isEditing: boolean
  msTitle: string
  msDate: string
  msNotes: string
  msSaving: boolean
  onChanged: () => Promise<void>
  onStartEdit: (m: Milestone) => void
  onResetForm: () => void
  onSave: (e: FormEvent) => void
  onRemove: (m: Milestone) => void
  onTitle: (value: string) => void
  onDate: (value: string) => void
  onNotes: (value: string) => void
}

export function MomentTimelineItem({
  babyId,
  birthDate,
  lang,
  milestone: m,
  focused,
  isEditing,
  msTitle,
  msDate,
  msNotes,
  msSaving,
  onChanged,
  onStartEdit,
  onResetForm,
  onSave,
  onRemove,
  onTitle,
  onDate,
  onNotes,
}: Props) {
  const { t } = useTranslation()
  const ageLabel = m.achieved_at
    ? t('milestoneAgeAt', {
        age: formatAge(ageDaysAt(birthDate, m.achieved_at), t),
      })
    : null
  const note = notesSnippet(m.notes)
  const editLabel = m.kind === 'memory' ? t('editMemory') : t('editMilestone')
  const saveLabel = m.kind === 'memory' ? t('saveMemory') : t('saveMilestone')

  return (
    <li
      id={`milestone-${m.id}`}
      className={focused ? 'milestone-timeline-item is-focused' : 'milestone-timeline-item'}
    >
      <span className="milestone-timeline-marker" aria-hidden />
      <div className="milestone-timeline-card">
        <div className="milestone-timeline-heading">
          <div className="milestone-timeline-heading-text">
            <span className="milestone-timeline-title">{m.title}</span>
            <span className="milestone-timeline-date">
              {m.achieved_at ? formatDate(m.achieved_at, lang) : '—'}
            </span>
          </div>
          <div className="milestone-timeline-actions">
            <Button
              variant="ghost"
              size="sm"
              icon="edit"
              iconOnly
              aria-label={editLabel}
              title={editLabel}
              onClick={() => (isEditing ? onResetForm() : onStartEdit(m))}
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
          </div>
        </div>
        {isEditing ? (
          <form className="form inline-form inline-edit-form" onSubmit={onSave}>
            <TextField
              label={t('milestoneTitle')}
              value={msTitle}
              onChange={(e) => onTitle(e.target.value)}
              required
            />
            <TextField
              label={t('milestoneDate')}
              type="date"
              value={msDate}
              onChange={(e) => onDate(e.target.value)}
            />
            <TextField
              label={t('notes')}
              value={msNotes}
              onChange={(e) => onNotes(e.target.value)}
            />
            <div className="form-actions">
              <Button
                variant="primary"
                type="submit"
                icon="check"
                busy={msSaving}
                disabled={!msTitle.trim()}
              >
                {saveLabel}
              </Button>
              <Button type="button" variant="ghost" onClick={onResetForm}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <>
            {ageLabel && <p className="milestone-timeline-meta">{ageLabel}</p>}
            {note && <p className="milestone-timeline-notes">{note}</p>}
          </>
        )}
        <MilestoneMediaGallery
          babyId={babyId}
          milestone={m}
          onChanged={onChanged}
          editMode={isEditing}
        />
      </div>
    </li>
  )
}

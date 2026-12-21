import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEvent } from '../api'
import { CARE_KINDS, careKindMeta, type CareKind } from '../lib/careKinds'
import {
  careDetailParts,
  careDetailReady,
  detailsPayload,
  draftFromEvent,
  EMPTY_CARE_DETAILS,
  type CareDetailDraft,
} from '../lib/careEventDetails'
import { CareEventFields } from './CareEventFields'
import { diaryDayDefaultOpen, groupEventsByDay } from '../lib/diaryGroups'
import {
  datetimeLocalToIso,
  formatDayCaption,
  formatDayHeading,
  formatDayJumpLabel,
  formatTime,
  parseApiDate,
  toDatetimeLocalValue,
} from '../lib/format'
import { formatDuration } from '../lib/weekSheet'
import { Badge } from './Badge'
import { Button } from './Button'
import { TextAreaField, TextField, SelectField } from './Field'
import { EmptyState } from './Feedback'
import { Icon } from './Icon'
import { List, ListRow } from './List'
import './DiaryTimeline.css'

type Props = {
  events: CareEvent[]
  onDelete: (event: CareEvent) => void
  onSave: (
    event: CareEvent,
    patch: {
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
    },
  ) => Promise<void> | void
}

export function DiaryTimeline({ events, onDelete, onSave }: Props) {
  const { t, i18n } = useTranslation()
  const jumpNavId = useId()
  const groups = useMemo(() => groupEventsByDay(events), [events])
  const [openByKey, setOpenByKey] = useState<Record<string, boolean>>({})
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editKind, setEditKind] = useState<CareKind>('sleep')
  const [editRecordedAt, setEditRecordedAt] = useState('')
  const [editDuration, setEditDuration] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editDetails, setEditDetails] = useState<CareDetailDraft>(EMPTY_CARE_DETAILS)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (editingId == null) return
    requestAnimationFrame(() => {
      document.getElementById(`diary-event-${editingId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    })
  }, [editingId])

  function isOpen(key: string, date: Date): boolean {
    if (key in openByKey) return openByKey[key]!
    return diaryDayDefaultOpen(date)
  }

  function setOpen(key: string, open: boolean) {
    setOpenByKey((prev) => ({ ...prev, [key]: open }))
  }

  function jumpToDay(key: string) {
    setOpen(key, true)
    requestAnimationFrame(() => {
      document.getElementById(`diary-day-${key}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  function startEdit(event: CareEvent) {
    const meta = careKindMeta(event.kind)
    setEditingId(event.id)
    setEditKind((meta?.kind ?? 'sleep') as CareKind)
    setEditRecordedAt(toDatetimeLocalValue(parseApiDate(event.recorded_at)))
    setEditDuration(event.duration_seconds != null ? String(event.duration_seconds) : '')
    setEditNotes(event.notes ?? '')
    setEditDetails(draftFromEvent(event))
  }

  async function saveEdit(event: CareEvent) {
    setSaving(true)
    try {
      const durationRaw = editDuration.trim()
      const duration_seconds =
        durationRaw === '' ? null : Math.max(0, Math.round(Number(durationRaw)))
      if (durationRaw !== '' && Number.isNaN(duration_seconds)) return
      if (!careDetailReady(editKind, editDetails)) return
      await onSave(event, {
        kind: editKind,
        recorded_at: datetimeLocalToIso(editRecordedAt),
        duration_seconds,
        notes: editNotes.trim() || null,
        ...detailsPayload(editKind, editDetails),
      })
      setEditingId(null)
    } finally {
      setSaving(false)
    }
  }

  if (groups.length === 0) {
    return <EmptyState icon="clock" title={t('timelineEmpty')} body={t('timelineEmptyHint')} />
  }

  return (
    <div className="diary-timeline">
      {groups.length > 1 && (
        <nav className="diary-jump" aria-labelledby={jumpNavId}>
          <p id={jumpNavId} className="subheading">
            {t('timelineJumpLabel')}
          </p>
          <div className="diary-jump-row" role="list">
            {groups.map((group) => (
              <button
                key={group.key}
                type="button"
                role="listitem"
                className="diary-jump-chip"
                onClick={() => jumpToDay(group.key)}
              >
                <span className="diary-jump-chip-label">
                  {formatDayJumpLabel(group.date, i18n.language, t)}
                </span>
                <Badge>{group.events.length}</Badge>
              </button>
            ))}
          </div>
        </nav>
      )}

      {groups.map((group) => {
        const open = isOpen(group.key, group.date)
        const heading = formatDayHeading(group.date, i18n.language, t)
        const caption = formatDayCaption(group.date, i18n.language)
        const panelId = `diary-day-panel-${group.key}`
        return (
          <section
            key={group.key}
            id={`diary-day-${group.key}`}
            className={open ? 'timeline-day is-open' : 'timeline-day'}
          >
            <h3 className="timeline-day-heading">
              <button
                type="button"
                className="timeline-day-toggle"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(group.key, !open)}
              >
                <span className="timeline-day-heading-text">
                  <span className="timeline-day-title">{heading}</span>
                  {caption && <span className="timeline-day-caption">{caption}</span>}
                </span>
                <Badge decorative>{group.events.length}</Badge>
                <Icon name="chevronDown" size={18} className="timeline-day-chevron" />
                <span className="visually-hidden">
                  {open
                    ? t('timelineDayCollapse', { day: heading })
                    : t('timelineDayExpand', { day: heading })}
                </span>
              </button>
            </h3>
            {open && (
              <div id={panelId} className="timeline-day-panel">
                <List label={heading}>
                  {group.events.map((event) => {
                    const meta = careKindMeta(event.kind)
                    const durationLabel = formatDuration(event.duration_seconds)
                    const timeLabel = formatTime(event.at, i18n.language)
                    const metaParts = [
                      timeLabel,
                      durationLabel,
                      ...careDetailParts(event, t),
                      event.reporter_display_name
                        ? t('reportedBy', { name: event.reporter_display_name })
                        : null,
                    ].filter(Boolean)
                    const isEditing = editingId === event.id
                    return (
                      <ListRow
                        key={event.id}
                        icon={meta?.icon ?? 'clock'}
                        tone={meta?.tone}
                        title={meta ? t(meta.labelKey) : event.kind}
                        meta={metaParts.join(' · ')}
                        trailing={
                          <span className="diary-event-actions">
                            <Button
                              variant="ghost"
                              size="sm"
                              icon="edit"
                              iconOnly
                              aria-label={t('edit')}
                              title={t('edit')}
                              onClick={() =>
                                isEditing ? setEditingId(null) : startEdit(event)
                              }
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              icon="trash"
                              iconOnly
                              aria-label={t('delete')}
                              title={t('delete')}
                              onClick={() => onDelete(event)}
                            />
                          </span>
                        }
                        below={
                          isEditing ? (
                            <form
                              id={`diary-event-${event.id}`}
                              className="diary-event-edit"
                              onSubmit={(e) => {
                                e.preventDefault()
                                void saveEdit(event)
                              }}
                            >
                              <SelectField
                                label={t('kind')}
                                value={editKind}
                                onChange={(e) => setEditKind(e.target.value as CareKind)}
                              >
                                {CARE_KINDS.map((k) => (
                                  <option key={k.kind} value={k.kind}>
                                    {t(k.labelKey)}
                                  </option>
                                ))}
                              </SelectField>
                              <TextField
                                label={t('recordedAt')}
                                type="datetime-local"
                                value={editRecordedAt}
                                onChange={(e) => setEditRecordedAt(e.target.value)}
                                required
                              />
                              <TextField
                                label={t('durationSeconds')}
                                type="number"
                                min={0}
                                step={1}
                                value={editDuration}
                                onChange={(e) => setEditDuration(e.target.value)}
                                hint={t('durationSecondsHint')}
                              />
                              <CareEventFields
                                kind={editKind}
                                draft={editDetails}
                                onChange={setEditDetails}
                              />
                              <TextAreaField
                                label={t('notes')}
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                rows={2}
                              />
                              <div className="form-actions">
                                <Button type="submit" icon="check" disabled={saving}>
                                  {t('save')}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  disabled={saving}
                                  onClick={() => setEditingId(null)}
                                >
                                  {t('cancel')}
                                </Button>
                              </div>
                            </form>
                          ) : undefined
                        }
                      />
                    )
                  })}
                </List>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

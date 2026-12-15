import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEvent } from '../api'
import { careKindMeta } from '../lib/careKinds'
import { diaryDayDefaultOpen, groupEventsByDay } from '../lib/diaryGroups'
import {
  formatDayCaption,
  formatDayHeading,
  formatDayJumpLabel,
  formatTime,
} from '../lib/format'
import { Button } from './Button'
import { EmptyState } from './Feedback'
import { Icon } from './Icon'
import { List, ListRow } from './List'
import './DiaryTimeline.css'

type Props = {
  events: CareEvent[]
  onDelete: (event: CareEvent) => void
}

export function DiaryTimeline({ events, onDelete }: Props) {
  const { t, i18n } = useTranslation()
  const jumpNavId = useId()
  const groups = useMemo(() => groupEventsByDay(events), [events])
  const [openByKey, setOpenByKey] = useState<Record<string, boolean>>({})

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

  if (groups.length === 0) {
    return <EmptyState icon="clock" title={t('timelineEmpty')} body={t('timelineEmptyHint')} />
  }

  return (
    <div className="diary-timeline">
      {groups.length > 1 && (
        <nav className="diary-jump" aria-labelledby={jumpNavId}>
          <p id={jumpNavId} className="diary-jump-label">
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
                <span className="diary-jump-chip-count">{group.events.length}</span>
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
                <span className="section-count" aria-hidden="true">
                  {group.events.length}
                </span>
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
                    return (
                      <ListRow
                        key={event.id}
                        icon={meta?.icon ?? 'clock'}
                        tone={meta?.tone}
                        title={meta ? t(meta.labelKey) : event.kind}
                        meta={
                          event.reporter_display_name
                            ? `${formatTime(event.at, i18n.language)} · ${t('reportedBy', {
                                name: event.reporter_display_name,
                              })}`
                            : formatTime(event.at, i18n.language)
                        }
                        trailing={
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            iconOnly
                            aria-label={t('delete')}
                            title={t('delete')}
                            onClick={() => onDelete(event)}
                          />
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

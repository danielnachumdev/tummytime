import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEvent, PumpSession, TummytimeTimer } from '../../api'
import { Button } from '../../components/Button'
import { EmptyState } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { JournalKindFilterControl } from '../../components/JournalKindFilter'
import { SegmentedControl } from '../../components/SegmentedControl'
import { careDetailParts } from '../../lib/careEventDetails'
import { careKindMeta } from '../../lib/careKinds'
import { filterByKind, type JournalKindFilter } from '../../lib/journalKindFilter'
import { formatTime, parseApiDate } from '../../lib/format'
import {
  clampIsoDay,
  clipIntervalToDay,
  dayBounds,
  dayFractionInZone,
  daysWithEntries,
  eventInterval,
  eventsForDay,
  isoDayKey,
  layoutDayEntries,
  monthGrid,
  parseIsoDay,
  shiftIsoDay,
  shiftMonth,
  summarizeDay,
  todayIsoDay,
  type JournalView,
} from '../../lib/journalDay'
import { activeTimeZone, zonedParts } from '../../lib/timezone'
import { formatDuration } from '../../lib/weekSheet'
import { CareEventEditForm, type CareEventPatch } from './CareEventEditForm'
import { JournalSheet } from './JournalSheet'
import './JournalDayView.css'

type Props = {
  events: CareEvent[]
  day: string
  view: JournalView
  now?: Date
  openEventIds?: ReadonlySet<number>
  tummyTimer?: TummytimeTimer | null
  pumpingEnabled?: boolean
  pumps?: PumpSession[]
  monthEvents?: CareEvent[]
  kindFilter?: JournalKindFilter
  onDayChange: (day: string) => void
  onViewChange: (view: JournalView) => void
  onKindFilterChange?: (filter: JournalKindFilter) => void
  onCalendarOpen?: (year: number, month: number) => void
  onDelete: (event: CareEvent) => void
  onSave: (event: CareEvent, patch: CareEventPatch) => Promise<void> | void
}

const HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24]

export function JournalDayView({
  events,
  day,
  view,
  now = new Date(),
  openEventIds = new Set(),
  tummyTimer = null,
  pumpingEnabled = false,
  pumps = [],
  monthEvents,
  kindFilter = 'all',
  onDayChange,
  onViewChange,
  onKindFilterChange,
  onCalendarOpen,
  onDelete,
  onSave,
}: Props) {
  const { t, i18n } = useTranslation()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [selected, setSelected] = useState<CareEvent | null>(null)
  const [cluster, setCluster] = useState<CareEvent[] | null>(null)
  const [editing, setEditing] = useState(false)
  const today = todayIsoDay(now)
  const visibleEvents = useMemo(() => filterByKind(events, kindFilter), [events, kindFilter])
  const intervals = useMemo(
    () => eventsForDay(visibleEvents, day, now, openEventIds),
    [visibleEvents, day, now, openEventIds],
  )
  const placements = useMemo(() => layoutDayEntries(intervals, day), [intervals, day])
  const summary = summarizeDay(visibleEvents, day, now, openEventIds, pumpingEnabled ? pumps : [])
  const showTummy = kindFilter === 'all'
  const isToday = day === today
  const dayDate = parseIsoDay(day) ?? now

  const closeCalendar = useCallback(() => setCalendarOpen(false), [])

  function openEvent(event: CareEvent) {
    setCluster(null)
    setSelected(event)
    setEditing(false)
  }

  return (
    <div className="journal-day">
      <div className="journal-toolbar">
        <DayPicker
          day={day}
          today={today}
          locale={i18n.language}
          calendarOpen={calendarOpen}
          monthEvents={monthEvents ?? events}
          now={now}
          openEventIds={openEventIds}
          onDayChange={(next) => {
            onDayChange(clampIsoDay(next, now))
            setCalendarOpen(false)
          }}
          onToggleCalendar={() => {
            const next = !calendarOpen
            setCalendarOpen(next)
            if (next) {
              const parts = zonedParts(dayDate)
              onCalendarOpen?.(parts.year, parts.month)
            }
          }}
          onCloseCalendar={closeCalendar}
          onMonthChange={onCalendarOpen}
        />
        <SegmentedControl<JournalView>
          label={t('journalViewLabel')}
          value={view}
          onChange={onViewChange}
          options={[
            { value: 'timeline', label: t('journalViewTimeline') },
            { value: 'list', label: t('journalViewList') },
          ]}
        />
      </div>

      {onKindFilterChange && (
        <JournalKindFilterControl value={kindFilter} onChange={onKindFilterChange} />
      )}

      <p className="journal-summary" aria-label={t('journalDaySummary')}>
        {(kindFilter === 'all' || kindFilter === 'feed') && (
          <span>
            {t('feeds')} {summary.feeds}
          </span>
        )}
        {(kindFilter === 'all' || kindFilter === 'diaper') && (
          <span>
            {t('diapers')} {summary.diapers}
          </span>
        )}
        {(kindFilter === 'all' || kindFilter === 'sleep') && (
          <span>
            {t('sleeps')} {formatDuration(summary.sleepSeconds) ?? t('durationZero')}
          </span>
        )}
        {pumpingEnabled && kindFilter === 'all' && (
          <span>
            {t('pumpTitle')} {summary.pumps}
          </span>
        )}
      </p>

      {intervals.length === 0 && !(showTummy && ongoingTummyOnDay(tummyTimer, day, now)) ? (
        <EmptyState icon="clock" title={t('journalEmptyDay')} body={t('journalEmptyDayHint')} />
      ) : view === 'timeline' ? (
        <DayTimeline
          day={day}
          now={now}
          isToday={isToday}
          placements={placements}
          tummyTimer={showTummy ? tummyTimer : null}
          locale={i18n.language}
          openEventIds={openEventIds}
          onOpen={openEvent}
          onCluster={setCluster}
        />
      ) : (
        <DayList
          intervals={intervals}
          day={day}
          locale={i18n.language}
          onOpen={openEvent}
        />
      )}

      {cluster && (
        <JournalSheet title={t('journalCluster', { count: cluster.length })} onClose={() => setCluster(null)}>
          <ul className="journal-cluster-list">
            {cluster.map((event) => (
              <li key={event.id}>
                <button type="button" className="journal-list-row" onClick={() => openEvent(event)}>
                  <EntryLabel event={event} day={day} locale={i18n.language} now={now} openEventIds={openEventIds} />
                </button>
              </li>
            ))}
          </ul>
        </JournalSheet>
      )}

      {selected && (
        <JournalSheet
          title={t('journalEntryDetails')}
          onClose={() => {
            setSelected(null)
            setEditing(false)
          }}
        >
          {editing ? (
            <CareEventEditForm
              event={selected}
              onCancel={() => setEditing(false)}
              onSave={async (event, patch) => {
                await onSave(event, patch)
                setSelected(null)
                setEditing(false)
              }}
            />
          ) : (
            <EventDetails
              event={selected}
              day={day}
              now={now}
              openEventIds={openEventIds}
              locale={i18n.language}
              onEdit={() => setEditing(true)}
              onDelete={() => {
                const event = selected
                setSelected(null)
                onDelete(event)
              }}
            />
          )}
        </JournalSheet>
      )}
    </div>
  )
}

function ongoingTummyOnDay(timer: TummytimeTimer | null, day: string, now: Date): boolean {
  if (!timer) return false
  const start = parseApiDate(timer.started_at)
  const bounds = dayBounds(day)
  if (!bounds) return false
  return start.getTime() < bounds.end.getTime() && now.getTime() > bounds.start.getTime()
}

function DayPicker({
  day,
  today,
  locale,
  calendarOpen,
  monthEvents,
  now,
  openEventIds,
  onDayChange,
  onToggleCalendar,
  onCloseCalendar,
  onMonthChange,
}: {
  day: string
  today: string
  locale: string
  calendarOpen: boolean
  monthEvents: CareEvent[]
  now: Date
  openEventIds: ReadonlySet<number>
  onDayChange: (day: string) => void
  onToggleCalendar: () => void
  onCloseCalendar: () => void
  onMonthChange?: (year: number, month: number) => void
}) {
  const { t } = useTranslation()
  const date = parseIsoDay(day) ?? now
  const label = dayLabel(day, today, locale, t)
  const filled = daysWithEntries(monthEvents, now, openEventIds)
  const parts = zonedParts(date)
  const [cursor, setCursor] = useState({ year: parts.year, month: parts.month })
  const pickerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setCursor({ year: parts.year, month: parts.month })
  }, [parts.year, parts.month, calendarOpen])

  useEffect(() => {
    if (!calendarOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseCalendar()
      }
    }
    function onPointer(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        onCloseCalendar()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointer)
    }
  }, [calendarOpen, onCloseCalendar])

  function moveMonth(delta: number) {
    setCursor((current) => {
      const next = shiftMonth(current.year, current.month, delta)
      onMonthChange?.(next.year, next.month)
      return next
    })
  }

  const cells = monthGrid(cursor.year, cursor.month)
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(cursor.year, cursor.month - 1, 1)))
  const nextMonth = shiftMonth(cursor.year, cursor.month, 1)
  const nextMonthBlocked =
    `${nextMonth.year}-${String(nextMonth.month).padStart(2, '0')}` > today.slice(0, 7)

  return (
    <div className="journal-picker" ref={pickerRef}>
      <Button
        variant="ghost"
        size="sm"
        icon="chevronLeft"
        iconOnly
        aria-label={t('journalPrevDay')}
        onClick={() => onDayChange(shiftIsoDay(day, -1))}
      />
      <button
        type="button"
        className="journal-day-label"
        aria-haspopup="dialog"
        aria-expanded={calendarOpen}
        aria-label={t('journalPickDay')}
        onClick={onToggleCalendar}
      >
        {label}
      </button>
      <Button
        variant="ghost"
        size="sm"
        icon="chevronRight"
        iconOnly
        aria-label={t('journalNextDay')}
        disabled={day >= today}
        onClick={() => onDayChange(shiftIsoDay(day, 1))}
      />
      {calendarOpen && (
        <div className="journal-calendar" role="dialog" aria-label={t('journalPickDay')}>
          <div className="journal-calendar-nav">
            <Button
              variant="ghost"
              size="sm"
              icon="chevronLeft"
              iconOnly
              aria-label={t('journalCalendarPrevMonth')}
              onClick={() => moveMonth(-1)}
            />
            <span>{monthTitle}</span>
            <Button
              variant="ghost"
              size="sm"
              icon="chevronRight"
              iconOnly
              aria-label={t('journalCalendarNextMonth')}
              disabled={nextMonthBlocked}
              onClick={() => moveMonth(1)}
            />
          </div>
          <div className="journal-calendar-week" aria-hidden="true">
            {weekdayLabels(locale).map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="journal-calendar-grid">
            {cells.map((cell, index) =>
              cell == null ? (
                <span key={`e-${index}`} />
              ) : (
                <button
                  key={cell}
                  type="button"
                  className={cell === day ? 'is-selected' : undefined}
                  disabled={cell > today}
                  data-empty={filled.has(cell) ? undefined : 'true'}
                  onClick={() => onDayChange(cell)}
                >
                  {Number(cell.slice(8))}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function dayLabel(
  day: string,
  today: string,
  locale: string,
  t: (key: string) => string,
): string {
  const date = parseIsoDay(day)
  if (!date) return day
  const formatted = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: activeTimeZone(),
  }).format(date)
  if (day === today) return `${t('today')}, ${formatted}`
  if (day === shiftIsoDay(today, -1)) return `${t('yesterday')}, ${formatted}`
  return formatted
}

function weekdayLabels(locale: string): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2026, 2, 1 + index)),
    ),
  )
}

function DayTimeline({
  day,
  now,
  isToday,
  placements,
  tummyTimer,
  locale,
  openEventIds,
  onOpen,
  onCluster,
}: {
  day: string
  now: Date
  isToday: boolean
  placements: ReturnType<typeof layoutDayEntries>
  tummyTimer: TummytimeTimer | null
  locale: string
  openEventIds: ReadonlySet<number>
  onOpen: (event: CareEvent) => void
  onCluster: (events: CareEvent[]) => void
}) {
  const { t } = useTranslation()
  const nowFrac = isToday ? dayFractionInZone(now, day) : null
  const tummy = tummyPlacement(tummyTimer, day, now)

  return (
    <div className="journal-timeline" aria-label={t('journalTimelineAria')}>
      <div className="journal-hours" aria-hidden="true">
        {HOURS.map((hour) => (
          <span key={hour} className="journal-hour" style={{ top: `${(hour / 24) * 100}%` }}>
            {String(hour).padStart(2, '0')}
          </span>
        ))}
      </div>
      <div className="journal-track">
        {HOURS.map((hour) => (
          <span
            key={hour}
            className="journal-gridline"
            style={{ top: `${(hour / 24) * 100}%` }}
            aria-hidden="true"
          />
        ))}
        {nowFrac != null && (
          <span className="journal-now" style={{ top: `${nowFrac * 100}%` }} aria-hidden="true">
            <span>{t('journalNow')}</span>
          </span>
        )}
        {placements.map((placement) => {
          const top = `${placement.startFrac * 100}%`
          const height = `${Math.max(2.2, (placement.endFrac - placement.startFrac) * 100)}%`
          const width = `calc((100% - 0.4rem) / ${placement.laneCount})`
          const inset = `calc(${placement.lane} * (100% - 0.4rem) / ${placement.laneCount})`
          if (placement.events.length > 1) {
            return (
              <button
                key={placement.key}
                type="button"
                className="journal-entry is-cluster"
                style={{ top, height, width, insetInlineStart: inset }}
                aria-label={t('journalCluster', { count: placement.events.length })}
                onClick={() => onCluster(placement.events)}
              >
                {placement.events.length}
              </button>
            )
          }
          const event = placement.events[0]!
          const meta = careKindMeta(event.kind)
          const label = entryAria(event, day, locale, t, now, openEventIds)
          return (
            <button
              key={placement.key}
              type="button"
              className="journal-entry"
              data-tone={meta?.tone}
              style={{ top, height, width, insetInlineStart: inset }}
              aria-label={label}
              onClick={() => onOpen(event)}
            >
              <Icon name={meta?.icon ?? 'clock'} size={14} />
              <span className="journal-entry-text">{meta ? t(meta.labelKey) : event.kind}</span>
            </button>
          )
        })}
        {tummy && (
          <span
            className="journal-entry is-live"
            data-tone="tummytime"
            style={{
              top: `${tummy.start * 100}%`,
              height: `${Math.max(2.2, (tummy.end - tummy.start) * 100)}%`,
              width: 'calc(100% - 0.4rem)',
              insetInlineStart: 0,
            }}
          >
            <Icon name="baby" size={14} />
            <span className="journal-entry-text">{t('tummytime')}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function tummyPlacement(
  timer: TummytimeTimer | null,
  day: string,
  now: Date,
): { start: number; end: number } | null {
  if (!timer || !ongoingTummyOnDay(timer, day, now)) return null
  const bounds = dayBounds(day)
  if (!bounds) return null
  const start = parseApiDate(timer.started_at)
  const clippedStart = new Date(Math.max(start.getTime(), bounds.start.getTime()))
  const clippedEnd = new Date(Math.min(now.getTime(), bounds.end.getTime()))
  if (clippedEnd.getTime() <= clippedStart.getTime()) return null
  return {
    start: dayFractionInZone(clippedStart, day),
    end: dayFractionInZone(clippedEnd, day),
  }
}

function DayList({
  intervals,
  day,
  locale,
  onOpen,
}: {
  intervals: ReturnType<typeof eventsForDay>
  day: string
  locale: string
  onOpen: (event: CareEvent) => void
}) {
  const { t } = useTranslation()
  return (
    <ul className="journal-list" aria-label={t('journalListAria')}>
      {intervals.map((interval) => (
        <li key={interval.event.id}>
          <button type="button" className="journal-list-row" onClick={() => onOpen(interval.event)}>
            <EntryLabel
              event={interval.event}
              day={day}
              locale={locale}
              clippedStart={clipIntervalToDay(interval, day)?.start}
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

function EntryLabel({
  event,
  day,
  locale,
  now,
  openEventIds,
  clippedStart,
}: {
  event: CareEvent
  day: string
  locale: string
  now?: Date
  openEventIds?: ReadonlySet<number>
  clippedStart?: Date
}) {
  const { t } = useTranslation()
  const meta = careKindMeta(event.kind)
  const at = clippedStart ?? parseApiDate(event.recorded_at)
  const detail = careDetailParts(event, t)[0]
  const duration = formatDuration(event.duration_seconds)
  void day
  void now
  void openEventIds
  return (
    <>
      <span className="journal-list-time">{formatTime(at, locale)}</span>
      <span className="journal-list-kind" data-tone={meta?.tone}>
        <Icon name={meta?.icon ?? 'clock'} size={16} />
        {meta ? t(meta.labelKey) : event.kind}
      </span>
      {detail && <span className="journal-list-detail">{detail}</span>}
      {duration && <span className="journal-list-duration">{duration}</span>}
    </>
  )
}

function entryAria(
  event: CareEvent,
  day: string,
  locale: string,
  t: (key: string) => string,
  now: Date,
  openEventIds: ReadonlySet<number>,
): string {
  const meta = careKindMeta(event.kind)
  const name = meta ? t(meta.labelKey) : event.kind
  const clipped = clipIntervalToDay(eventInterval(event, now, openEventIds), day)
  const time = formatTime(clipped?.start ?? parseApiDate(event.recorded_at), locale)
  return `${name}, ${time}`
}

function EventDetails({
  event,
  day,
  now,
  openEventIds,
  locale,
  onEdit,
  onDelete,
}: {
  event: CareEvent
  day: string
  now: Date
  openEventIds: ReadonlySet<number>
  locale: string
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const meta = careKindMeta(event.kind)
  const intervalStart = parseApiDate(event.recorded_at)
  const details = careDetailParts(event, t)
  const duration = formatDuration(event.duration_seconds)
  void day
  void now
  void openEventIds
  return (
    <div className="journal-details">
      <p className="journal-details-kind" data-tone={meta?.tone}>
        <Icon name={meta?.icon ?? 'clock'} size={18} />
        {meta ? t(meta.labelKey) : event.kind}
      </p>
      <dl>
        <div>
          <dt>{t('recordedAt')}</dt>
          <dd>
            {formatTime(intervalStart, locale)}
            {isoDayKey(intervalStart) !== day ? ` · ${isoDayKey(intervalStart)}` : ''}
          </dd>
        </div>
        {duration && (
          <div>
            <dt>{t('journalDuration')}</dt>
            <dd>{duration}</dd>
          </div>
        )}
        {details.map((part) => (
          <div key={part}>
            <dt>{t('careDetail')}</dt>
            <dd>{part}</dd>
          </div>
        ))}
        {event.notes && (
          <div>
            <dt>{t('notes')}</dt>
            <dd>{event.notes}</dd>
          </div>
        )}
        {event.reporter_display_name && (
          <div>
            <dt>{t('journalReportedBy')}</dt>
            <dd>{event.reporter_display_name}</dd>
          </div>
        )}
      </dl>
      <div className="form-actions">
        <Button icon="edit" onClick={onEdit}>
          {t('edit')}
        </Button>
        <Button variant="danger" icon="trash" onClick={onDelete}>
          {t('delete')}
        </Button>
      </div>
    </div>
  )
}

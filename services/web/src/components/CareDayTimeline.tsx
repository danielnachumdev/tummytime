import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareEvent } from '../api'
import { careKindMeta } from '../lib/careKinds'
import {
  buildDayStrips,
  dayFraction,
  isDiaperKind,
  isFeedKind,
  isSleepKind,
  isTummytimeKind,
  type StatsWindow,
  type TimedCareEvent,
} from '../lib/careActivitySeries'
import { dayKey, formatDayHeading, formatTime } from '../lib/format'
import type { JournalKindFilter } from '../lib/journalKindFilter'
import { EmptyState } from './Feedback'
import './CareDayTimeline.css'

type Props = {
  events: CareEvent[]
  window: StatsWindow
  kindFilter?: JournalKindFilter
}

const HOUR_MARKS = [0, 6, 12, 18, 24] as const

export function CareDayTimeline({ events, window, kindFilter = 'all' }: Props) {
  const { t, i18n } = useTranslation()
  const now = useMemo(() => new Date(), [events, window])
  const strips = useMemo(() => buildDayStrips(events, window, now), [events, window, now])
  const hasAny = strips.some((s) => s.events.length > 0)
  const todayKey = dayKey(now)
  const nowFrac = dayFraction(now)

  if (!hasAny) {
    return (
      <EmptyState
        icon="clock"
        title={t('activityTimelineEmpty')}
        body={t('activityTimelineEmptyHint')}
      />
    )
  }

  return (
    <div className="care-day-timeline" role="list" aria-label={t('activityTimelineAria')}>
      <div className="care-day-timeline-hours" aria-hidden="true">
        <span className="care-day-timeline-hours-spacer" />
        <div className="care-day-timeline-hours-track">
          {HOUR_MARKS.map((h) => (
            <span
              key={h}
              className="care-day-timeline-hour"
              style={{ insetInlineStart: `${(h / 24) * 100}%` }}
            >
              {h === 24 ? '24' : String(h).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>

      {strips.map((strip) => {
        const isToday = strip.key === todayKey
        const feeds = strip.events.filter((e) => isFeedKind(e.kind) || e.kind === 'solids')
        const diapers = strip.events.filter((e) => isDiaperKind(e.kind) || e.kind === 'diaper_dry')
        const sleeps = strip.events.filter((e) => isSleepKind(e.kind))
        const tummy = strip.events.filter((e) => isTummytimeKind(e.kind))
        const showFeeds = kindFilter === 'all' || kindFilter === 'feed'
        const showDiapers = kindFilter === 'all' || kindFilter === 'diaper'
        const showSleep = kindFilter === 'all' || kindFilter === 'sleep'
        const showTummy = kindFilter === 'all'
        return (
          <div key={strip.key} className="care-day-strip" role="listitem">
            <div className="care-day-strip-label">
              <span className="care-day-strip-day">
                {formatDayHeading(strip.date, i18n.language, t)}
              </span>
              <span className="care-day-strip-count">{strip.events.length}</span>
            </div>
            <div className="care-day-strip-lanes">
              {showFeeds && (
                <Lane
                  label={t('feeds')}
                  events={feeds}
                  language={i18n.language}
                  kindLabel={(e) => {
                    const meta = careKindMeta(e.kind)
                    return meta ? t(meta.labelKey) : e.kind
                  }}
                />
              )}
              {showDiapers && (
                <Lane
                  label={t('diapers')}
                  events={diapers}
                  language={i18n.language}
                  kindLabel={(e) => {
                    const meta = careKindMeta(e.kind)
                    return meta ? t(meta.labelKey) : e.kind
                  }}
                />
              )}
              {showSleep && (
                <Lane
                  label={t('sleeps')}
                  events={sleeps}
                  language={i18n.language}
                  kindLabel={(e) => {
                    const meta = careKindMeta(e.kind)
                    return meta ? t(meta.labelKey) : e.kind
                  }}
                />
              )}
              {showTummy && (
                <Lane
                  label={t('tummytime')}
                  events={tummy}
                  language={i18n.language}
                  kindLabel={(e) => {
                    const meta = careKindMeta(e.kind)
                    return meta ? t(meta.labelKey) : e.kind
                  }}
                />
              )}
              {isToday && (
                <span
                  className="care-day-now"
                  style={{ insetInlineStart: `${nowFrac * 100}%` }}
                  title={formatTime(now, i18n.language)}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        )
      })}

      <ul className="care-day-timeline-legend" aria-hidden="true">
        {(kindFilter === 'all' || kindFilter === 'feed') && (
          <li>
            <span className="care-day-lane-dot" data-lane="feed" />
            {t('feeds')}
          </li>
        )}
        {(kindFilter === 'all' || kindFilter === 'diaper') && (
          <li>
            <span className="care-day-lane-dot" data-lane="diaper" />
            {t('diapers')}
          </li>
        )}
        {(kindFilter === 'all' || kindFilter === 'sleep') && (
          <li>
            <span className="care-day-lane-dot" data-lane="sleep" />
            {t('sleeps')}
          </li>
        )}
        {kindFilter === 'all' && (
          <li>
            <span className="care-day-lane-dot" data-lane="tummytime" />
            {t('tummytime')}
          </li>
        )}
      </ul>
    </div>
  )
}

function Lane({
  label,
  events,
  language,
  kindLabel,
}: {
  label: string
  events: TimedCareEvent[]
  language: string
  kindLabel: (e: TimedCareEvent) => string
}) {
  return (
    <div className="care-day-lane" aria-label={label}>
      <span className="care-day-lane-label">{label}</span>
      <div className="care-day-lane-track">
        {events.map((event) => {
          const meta = careKindMeta(event.kind)
          const frac = dayFraction(event.at)
          const title = `${kindLabel(event)} · ${formatTime(event.at, language)}`
          return (
            <span
              key={event.id}
              className="care-day-marker"
              data-tone={meta?.tone}
              style={{ insetInlineStart: `${frac * 100}%` }}
              title={title}
              aria-label={title}
              role="img"
            />
          )
        })}
      </div>
    </div>
  )
}

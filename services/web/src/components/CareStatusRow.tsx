import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { CareStats, SleepTimer } from '../api'
import {
  currentRestStatus,
  elapsedSecondsSince,
  lastDiaperAt,
  lastFeedAt,
} from '../lib/careStatus'
import { formatHoursAgo } from '../lib/format'
import { formatDuration } from '../lib/weekSheet'
import { genderContext } from '../lib/genderContext'
import { Icon, type IconName } from './Icon'
import './CareStatusRow.css'

type Props = {
  babyId: number
  sex?: string | null
  stats: CareStats | null
  sleepTimer: SleepTimer | null
  statsLoadedAt?: number
}

export function CareStatusRow({
  babyId,
  sex,
  stats,
  sleepTimer,
  statsLoadedAt = 0,
}: Props) {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  const journal = `/babies/${babyId}/log`
  const feedAt = lastFeedAt(stats)
  const diaperAt = lastDiaperAt(stats)
  const rest = currentRestStatus(stats, sleepTimer)
  const gender = genderContext(sex)
  const sleeping = sleepTimer != null

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), sleeping ? 1000 : 15_000)
    return () => window.clearInterval(id)
  }, [sleeping])

  if (stats == null) return null

  const extra =
    sleeping && statsLoadedAt > 0 ? Math.max(0, Math.floor((now - statsLoadedAt) / 1000)) : 0
  const sleepSeconds = (stats.sleep_duration_seconds ?? 0) + extra
  const awakeSeconds = Math.max(0, (stats.awake_seconds ?? 0) - extra)
  const showToday = sleepSeconds > 0 || sleeping

  return (
    <div className="care-overview">
      <div className="care-status-row" role="group" aria-label={t('careStatusRow')}>
        <StatusLink
          to={journal}
          icon="bottle"
          tone="feed-bottle"
          label={t('careStatusLastFeed')}
          value={agoLabel(feedAt, now, i18n.language, t('notYet'))}
          empty={feedAt == null}
        />
        <StatusLink
          to={journal}
          icon="diaper"
          tone="diaper-dry"
          label={t('careStatusLastDiaper')}
          value={agoLabel(diaperAt, now, i18n.language, t('notYet'))}
          empty={diaperAt == null}
        />
        <StatusLink
          to={journal}
          icon={rest?.state === 'asleep' ? 'moon' : 'sun'}
          tone={rest?.state === 'asleep' ? 'sleep' : 'wakeup'}
          label={
            rest == null
              ? t('careStatusRest')
              : rest.state === 'asleep'
                ? t('careStatusAsleep', { context: gender })
                : t('careStatusAwake', { context: gender })
          }
          value={rest == null ? t('notYet') : durationLabel(rest.since, now, t('durationZero'))}
          empty={rest == null}
        />
      </div>
      {showToday && (
        <p className="care-day-totals" aria-label={t('careStatusToday')}>
          <span>
            {t('careStatusSleepToday')}{' '}
            <strong>{formatDuration(sleepSeconds) ?? t('durationZero')}</strong>
          </span>
          <span>
            {t('careStatusAwakeToday')}{' '}
            <strong>{formatDuration(awakeSeconds) ?? t('durationZero')}</strong>
          </span>
        </p>
      )}
    </div>
  )
}

function StatusLink({
  to,
  icon,
  tone,
  label,
  value,
  empty,
}: {
  to: string
  icon: IconName
  tone: string
  label: string
  value: string
  empty: boolean
}) {
  return (
    <Link
      to={to}
      className={empty ? 'care-status is-empty' : 'care-status'}
      data-tone={tone}
      aria-label={`${label}: ${value}`}
    >
      <span className="care-status-label">
        <Icon name={icon} size={14} />
        {label}
      </span>
      <span className="care-status-value">{value}</span>
    </Link>
  )
}

function agoLabel(at: Date | null, nowMs: number, locale: string, empty: string): string {
  if (at == null) return empty
  const hours = Math.max(0, (nowMs - at.getTime()) / 3_600_000)
  return formatHoursAgo(hours, locale)
}

function durationLabel(since: Date, nowMs: number, zero: string): string {
  return formatDuration(elapsedSecondsSince(since, nowMs)) ?? zero
}

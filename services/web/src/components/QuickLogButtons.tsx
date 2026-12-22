import { useTranslation } from 'react-i18next'
import type { CareStats, FeedTimerKind } from '../api'
import { isFeedKind, type CareKind, type CareKindMeta } from '../lib/careKinds'
import { formatElapsedLabel, formatHoursAgo } from '../lib/format'
import { Icon } from './Icon'
import './QuickLogButtons.css'

type Props = {
  stats?: CareStats | null
  busyKind?: CareKind | null
  /** Count bubbles only make sense for a same-day window. */
  showCounts?: boolean
  /** Live elapsed when a shared tummytime timer is running. */
  tummytimeElapsedSeconds?: number | null
  /** Live elapsed when a shared sleep timer is running. */
  sleepElapsedSeconds?: number | null
  /** Family chose timer feed logging, so feed tiles start a shared session. */
  feedTimerMode?: boolean
  /** Kind of the running shared feed timer. */
  feedRunningKind?: FeedTimerKind | null
  /** Live elapsed when a shared feed timer is running. */
  feedElapsedSeconds?: number | null
  kinds: CareKindMeta[]
  onLog: (kind: CareKind) => void
}

export function QuickLogButtons({
  stats,
  busyKind,
  showCounts = true,
  tummytimeElapsedSeconds = null,
  sleepElapsedSeconds = null,
  feedTimerMode = false,
  feedRunningKind = null,
  feedElapsedSeconds = null,
  kinds,
  onLog,
}: Props) {
  const { t, i18n } = useTranslation()
  const tummyRunning = tummytimeElapsedSeconds != null
  const sleepRunning = sleepElapsedSeconds != null
  const feedRunning = feedRunningKind != null && feedElapsedSeconds != null
  return (
    <div className="quick-log" role="group" aria-label={t('quickLog')}>
      {kinds.map((k) => {
        const hours = stats?.hours_since[k.kind]
        const count = showCounts ? stats?.counts[k.kind] : undefined
        const busy = busyKind === k.kind
        const isTummyRunning = k.kind === 'tummytime' && tummyRunning
        const isSleepRunning = k.kind === 'sleep' && sleepRunning
        const isWakeStop = k.kind === 'wakeup' && sleepRunning
        const isFeed = isFeedKind(k.kind)
        const isFeedRunning = isFeed && feedRunning && feedRunningKind === k.kind
        const isFeedSwitch = isFeed && feedRunning && feedRunningKind !== k.kind
        const feedIdleTimer = feedTimerMode && isFeed && !feedRunning
        const timerRunning = isTummyRunning || isSleepRunning || isFeedRunning
        return (
          <button
            key={k.kind}
            type="button"
            className={timerRunning || isWakeStop ? 'quick-tile is-timer-running' : 'quick-tile'}
            data-tone={k.tone}
            disabled={busyKind != null || isTummyRunning || isSleepRunning}
            aria-busy={busy || undefined}
            onClick={() => onLog(k.kind)}
          >
            <span className="quick-tile-icon">
              <Icon
                name={
                  busy
                    ? 'check'
                    : isTummyRunning || isFeedRunning
                      ? 'pause'
                      : isSleepRunning
                        ? 'moon'
                        : k.icon
                }
                size={24}
              />
              {k.side === 'left' && <span className="quick-tile-side">{t('sideLeftShort')}</span>}
              {k.side === 'right' && <span className="quick-tile-side">{t('sideRightShort')}</span>}
            </span>
            <span className="quick-tile-label">{t(k.labelKey)}</span>
            <span className="quick-tile-meta">
              {isTummyRunning
                ? formatElapsedLabel(tummytimeElapsedSeconds)
                : isSleepRunning
                  ? formatElapsedLabel(sleepElapsedSeconds)
                  : isFeedRunning
                    ? formatElapsedLabel(feedElapsedSeconds)
                    : isWakeStop
                      ? t('sleepTimerWakeTap')
                      : isFeedSwitch
                        ? t('feedTimerSwitch')
                        : hours != null
                          ? formatHoursAgo(hours, i18n.language)
                          : k.startsTimer || feedIdleTimer
                            ? t('tummytimeTimerIdle')
                            : t('notYet')}
            </span>
            {count != null && count > 0 && !timerRunning && (
              <span className="quick-tile-count" aria-label={t('countLogged', { count })}>
                {count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

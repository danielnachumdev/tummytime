import { useTranslation } from 'react-i18next'
import type { CareStats } from '../api'
import { CARE_KINDS, type CareKind } from '../lib/careKinds'
import { formatHoursAgo } from '../lib/format'
import { formatElapsedLabel } from '../lib/useTummytimeTimer'
import { Icon } from './Icon'
import './QuickLogButtons.css'

type Props = {
  stats?: CareStats | null
  busyKind?: CareKind | null
  /** Count bubbles only make sense for a same-day window. */
  showCounts?: boolean
  /** Live elapsed when a shared tummytime timer is running. */
  tummytimeElapsedSeconds?: number | null
  onLog: (kind: CareKind) => void
}

export function QuickLogButtons({
  stats,
  busyKind,
  showCounts = true,
  tummytimeElapsedSeconds = null,
  onLog,
}: Props) {
  const { t, i18n } = useTranslation()
  const timerRunning = tummytimeElapsedSeconds != null
  return (
    <div className="quick-log" role="group" aria-label={t('quickLog')}>
      {CARE_KINDS.map((k) => {
        const hours = stats?.hours_since[k.kind]
        const count = showCounts ? stats?.counts[k.kind] : undefined
        const busy = busyKind === k.kind
        const isTummyRunning = k.kind === 'tummytime' && timerRunning
        return (
          <button
            key={k.kind}
            type="button"
            className={isTummyRunning ? 'quick-tile is-timer-running' : 'quick-tile'}
            data-tone={k.tone}
            disabled={busyKind != null || isTummyRunning}
            aria-busy={busy || undefined}
            onClick={() => onLog(k.kind)}
          >
            <span className="quick-tile-icon">
              <Icon name={busy ? 'check' : isTummyRunning ? 'pause' : k.icon} size={24} />
              {k.side === 'left' && <span className="quick-tile-side">{t('sideLeftShort')}</span>}
              {k.side === 'right' && <span className="quick-tile-side">{t('sideRightShort')}</span>}
            </span>
            <span className="quick-tile-label">{t(k.labelKey)}</span>
            <span className="quick-tile-meta">
              {isTummyRunning
                ? formatElapsedLabel(tummytimeElapsedSeconds)
                : hours != null
                  ? formatHoursAgo(hours, i18n.language)
                  : k.startsTimer
                    ? t('tummytimeTimerIdle')
                    : t('notYet')}
            </span>
            {count != null && count > 0 && !isTummyRunning && (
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

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CareStats } from '../api'
import { formatDuration } from '../lib/weekSheet'
import { StatGrid, StatTile } from './StatTile'

type Props = {
  stats: CareStats | null
  sleeping?: boolean
  statsLoadedAt?: number
}

export function SleepDayTotals({ stats, sleeping = false, statsLoadedAt = 0 }: Props) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!sleeping) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [sleeping])

  const extra =
    sleeping && stats && statsLoadedAt > 0 ? Math.max(0, Math.floor((now - statsLoadedAt) / 1000)) : 0
  const sleepSeconds = (stats?.sleep_duration_seconds ?? 0) + extra
  const awakeSeconds = Math.max(0, (stats?.awake_seconds ?? 0) - extra)
  if (sleepSeconds <= 0 && !sleeping) return null
  return (
    <div className="sleep-day-totals">
      <StatGrid compact>
        <StatTile
          label={t('sleep')}
          value={formatDuration(sleepSeconds) ?? t('durationZero')}
          meta={t('today')}
          icon="moon"
          tone="sleep"
        />
        <StatTile
          label={t('awake')}
          value={formatDuration(awakeSeconds) ?? t('durationZero')}
          meta={t('today')}
          icon="sun"
          tone="wakeup"
        />
      </StatGrid>
    </div>
  )
}

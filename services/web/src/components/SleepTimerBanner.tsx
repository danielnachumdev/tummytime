import { useTranslation } from 'react-i18next'
import type { SleepTimer } from '../api'
import { formatElapsedLabel } from '../lib/format'
import { Button } from './Button'
import { Icon } from './Icon'
import './TummytimeTimerBanner.css'
import './SleepTimerBanner.css'

type Props = {
  timer: SleepTimer
  elapsedSeconds: number
  busy?: boolean
  onWake: () => void
  onCancel: () => void
}

export function SleepTimerBanner({ timer, elapsedSeconds, busy, onWake, onCancel }: Props) {
  const { t } = useTranslation()
  return (
    <div className="tummytime-timer-banner sleep-timer-banner" data-tone="sleep" role="status">
      <span className="tummytime-timer-banner-icon">
        <Icon name="moon" size={22} />
      </span>
      <div className="tummytime-timer-banner-body">
        <p className="tummytime-timer-banner-title">{t('sleepTimerRunning')}</p>
        <p className="tummytime-timer-banner-meta">
          <span className="tummytime-timer-banner-elapsed" aria-live="polite">
            {formatElapsedLabel(elapsedSeconds)}
          </span>
          <span>{t('tummytimeTimerStartedBy', { name: timer.started_by_display_name })}</span>
        </p>
      </div>
      <div className="sleep-timer-banner-actions">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          {t('sleepTimerCancel')}
        </Button>
        <Button variant="primary" size="sm" icon="sun" disabled={busy} onClick={onWake}>
          {t('sleepTimerWake')}
        </Button>
      </div>
    </div>
  )
}

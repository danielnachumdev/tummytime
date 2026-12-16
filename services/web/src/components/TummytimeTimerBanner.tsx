import { useTranslation } from 'react-i18next'
import type { TummytimeTimer } from '../api'
import { formatElapsedLabel } from '../lib/useTummytimeTimer'
import { Button } from './Button'
import { Icon } from './Icon'
import './TummytimeTimerBanner.css'

type Props = {
  timer: TummytimeTimer
  elapsedSeconds: number
  busy?: boolean
  onStop: () => void
}

export function TummytimeTimerBanner({ timer, elapsedSeconds, busy, onStop }: Props) {
  const { t } = useTranslation()
  return (
    <div className="tummytime-timer-banner" data-tone="tummytime" role="status">
      <span className="tummytime-timer-banner-icon">
        <Icon name="baby" size={22} />
      </span>
      <div className="tummytime-timer-banner-body">
        <p className="tummytime-timer-banner-title">{t('tummytimeTimerRunning')}</p>
        <p className="tummytime-timer-banner-meta">
          <span className="tummytime-timer-banner-elapsed" aria-live="polite">
            {formatElapsedLabel(elapsedSeconds)}
          </span>
          <span>
            {t('tummytimeTimerStartedBy', { name: timer.started_by_display_name })}
          </span>
        </p>
      </div>
      <Button
        variant="primary"
        size="sm"
        icon="pause"
        disabled={busy}
        onClick={onStop}
      >
        {t('tummytimeTimerStop')}
      </Button>
    </div>
  )
}

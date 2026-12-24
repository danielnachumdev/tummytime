import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FeedTimer } from '../api'
import { careKindMeta } from '../lib/careKinds'
import { formatElapsedLabel } from '../lib/format'
import { Button } from './Button'
import { Icon } from './Icon'
import './TummytimeTimerBanner.css'
import './FeedTimerBanner.css'

type Props = {
  timer: FeedTimer
  elapsedSeconds: number
  busy?: boolean
  onStop: (amount?: number, amountUnit?: string) => void
  onCancel: () => void
}

export function FeedTimerBanner({ timer, elapsedSeconds, busy, onStop, onCancel }: Props) {
  const { t } = useTranslation()
  const meta = careKindMeta(timer.kind)
  const [amount, setAmount] = useState('')
  const bottle = timer.kind === 'feed_bottle'
  return (
    <div className="tummytime-timer-banner feed-timer-banner" data-tone={meta?.tone ?? 'feed-bottle'} role="status">
      <span className="tummytime-timer-banner-icon">
        <Icon name={meta?.icon ?? 'bottle'} size={22} />
      </span>
      <div className="tummytime-timer-banner-body">
        <p className="tummytime-timer-banner-title">
          {t('feedTimerRunning', { kind: meta ? t(meta.labelKey) : timer.kind })}
        </p>
        <p className="tummytime-timer-banner-meta">
          <span className="tummytime-timer-banner-elapsed" aria-live="polite">
            {formatElapsedLabel(elapsedSeconds)}
          </span>
          <span>{t('tummytimeTimerStartedBy', { name: timer.started_by_display_name })}</span>
        </p>
        {bottle && (
          <label className="feed-timer-amount">
            <span>{t('feedTimerAmount')}</span>
            <input
              type="number"
              min="0"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
              aria-required="true"
              placeholder={t('feedTimerAmountHint')}
            />
          </label>
        )}
      </div>
      <div className="feed-timer-banner-actions">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          {t('sleepTimerCancel')}
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={busy || (bottle && !(Number(amount) > 0))}
          onClick={() => {
            const parsed = Number(amount)
            onStop(bottle && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined)
          }}
        >
          {t('feedTimerStop')}
        </Button>
      </div>
    </div>
  )
}

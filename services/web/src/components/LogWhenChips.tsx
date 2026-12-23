import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  AGO_MINUTES,
  STEP_MINUTES,
  canStepLater,
  stepLogWhen,
  type LogWhen,
} from '../lib/logWhen'
import './LogWhenChips.css'

type Props = {
  value: LogWhen
  onChange: (when: LogWhen) => void
}

function agoLabel(minutes: number, t: TFunction): string {
  if (minutes < 60) return t('logWhenAgo', { n: minutes })
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? t('logWhenAgoHours', { h }) : t('logWhenAgoHm', { h, m })
}

function stepAriaLabel(delta: number, t: TFunction): string {
  const n = Math.abs(delta)
  if (n === 60) return t(delta < 0 ? 'logWhenSubtractHour' : 'logWhenAddHour')
  return t(delta < 0 ? 'logWhenSubtractMinutes' : 'logWhenAddMinutes', { n })
}

export function LogWhenChips({ value, onChange }: Props) {
  const { t } = useTranslation()
  const backfill = value.kind === 'ago' || value.kind === 'yesterday'
  const whenLabel =
    value.kind === 'ago'
      ? agoLabel(value.minutes, t)
      : value.kind === 'yesterday'
        ? t('yesterday')
        : t('logWhenNow')
  const laterEnabled = canStepLater(value)
  return (
    <div className="log-when" role="group" aria-label={t('logWhen')}>
      <span className="log-when-label">{t('logWhen')}</span>
      <div className="log-when-chips">
        <button
          type="button"
          className={value.kind === 'now' ? 'log-when-chip is-active' : 'log-when-chip'}
          aria-pressed={value.kind === 'now'}
          onClick={() => onChange({ kind: 'now' })}
        >
          {t('logWhenNow')}
        </button>
        {AGO_MINUTES.map((minutes) => (
          <button
            key={minutes}
            type="button"
            className={
              value.kind === 'ago' && value.minutes === minutes
                ? 'log-when-chip is-active'
                : 'log-when-chip'
            }
            aria-pressed={value.kind === 'ago' && value.minutes === minutes}
            onClick={() => onChange({ kind: 'ago', minutes })}
          >
            {t('logWhenAgo', { n: minutes })}
          </button>
        ))}
        <button
          type="button"
          className={value.kind === 'yesterday' ? 'log-when-chip is-active' : 'log-when-chip'}
          aria-pressed={value.kind === 'yesterday'}
          onClick={() => onChange({ kind: 'yesterday' })}
        >
          {t('yesterday')}
        </button>
      </div>
      <div className="log-when-steps" role="group" aria-label={t('logWhenAdjust')}>
        {STEP_MINUTES.map((delta) => {
          const n = Math.abs(delta)
          return (
            <button
              key={delta}
              type="button"
              className="log-when-chip log-when-step"
              aria-label={stepAriaLabel(delta, t)}
              disabled={delta > 0 && !laterEnabled}
              onClick={() => onChange(stepLogWhen(value, delta))}
            >
              <bdi dir="ltr">
                {delta < 0 ? '−' : '+'}
                {n === 60 ? 1 : n}
              </bdi>
              {t(n === 60 ? 'logWhenUnitHour' : 'logWhenUnitMinutes')}
            </button>
          )
        })}
      </div>
      {backfill && (
        <p className="log-when-hint" role="status">
          {t('logWhenActiveHint', { when: whenLabel })}
        </p>
      )}
    </div>
  )
}

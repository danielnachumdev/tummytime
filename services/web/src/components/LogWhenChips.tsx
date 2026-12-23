import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Icon } from './Icon'
import { formatDate, formatTime } from '../lib/format'
import {
  STEP_SIZES,
  canStepLater,
  logWhenToIso,
  stepLogWhen,
  type LogWhen,
  type StepSize,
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
  const { t, i18n } = useTranslation()
  const [step, setStep] = useState<StepSize>(5)
  const now = new Date()
  const iso = logWhenToIso(value, now)
  const at = iso ? new Date(iso) : null
  const primary =
    value.kind === 'ago'
      ? agoLabel(value.minutes, t)
      : value.kind === 'yesterday'
        ? t('yesterday')
        : value.kind === 'custom'
          ? t('customTime')
          : t('logWhenNow')
  const clock =
    at &&
    (at.toDateString() === now.toDateString()
      ? formatTime(at, i18n.language)
      : `${formatDate(at, i18n.language)} · ${formatTime(at, i18n.language)}`)
  const backfill = value.kind !== 'now'
  return (
    <div className="log-when" role="group" aria-label={t('logWhen')}>
      <span className="log-when-label">{t('logWhen')}</span>
      <div className={backfill ? 'log-when-stepper is-active' : 'log-when-stepper'}>
        <button
          type="button"
          className="log-when-step"
          aria-label={stepAriaLabel(-step, t)}
          onClick={() => onChange(stepLogWhen(value, -step, new Date()))}
        >
          <Icon name="minus" size={18} />
        </button>
        <p className="log-when-value" role="status">
          <strong>{primary}</strong>
          {clock && <span>{clock}</span>}
        </p>
        <button
          type="button"
          className="log-when-step"
          aria-label={stepAriaLabel(step, t)}
          disabled={!canStepLater(value, now)}
          onClick={() => onChange(stepLogWhen(value, step, new Date()))}
        >
          <Icon name="plus" size={18} />
        </button>
      </div>
      <div className="log-when-row">
        <div className="log-when-sizes" role="group" aria-label={t('logWhenStepSize')}>
          {STEP_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className={size === step ? 'log-when-size is-active' : 'log-when-size'}
              aria-pressed={size === step}
              aria-label={
                size === 60 ? t('logWhenStepHour') : t('logWhenStepMinutes', { n: size })
              }
              onClick={() => setStep(size)}
            >
              <bdi dir="ltr">{size === 60 ? 1 : size}</bdi>
              {t(size === 60 ? 'logWhenUnitHour' : 'logWhenUnitMinutes')}
            </button>
          ))}
        </div>
        <div className="log-when-chips">
          <button
            type="button"
            className={value.kind === 'now' ? 'log-when-chip is-active' : 'log-when-chip'}
            aria-pressed={value.kind === 'now'}
            onClick={() => onChange({ kind: 'now' })}
          >
            {t('logWhenNow')}
          </button>
          <button
            type="button"
            className={value.kind === 'yesterday' ? 'log-when-chip is-active' : 'log-when-chip'}
            aria-pressed={value.kind === 'yesterday'}
            onClick={() => onChange({ kind: 'yesterday' })}
          >
            {t('yesterday')}
          </button>
        </div>
      </div>
    </div>
  )
}

import { useTranslation } from 'react-i18next'
import { AGO_MINUTES, type LogWhen } from '../lib/logWhen'
import './LogWhenChips.css'

type Props = {
  value: LogWhen
  onChange: (when: LogWhen) => void
}

export function LogWhenChips({ value, onChange }: Props) {
  const { t } = useTranslation()
  const backfill = value.kind === 'ago' || value.kind === 'yesterday'
  const whenLabel =
    value.kind === 'ago'
      ? t('logWhenAgo', { n: value.minutes })
      : value.kind === 'yesterday'
        ? t('yesterday')
        : t('logWhenNow')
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
      {backfill && (
        <p className="log-when-hint" role="status">
          {t('logWhenActiveHint', { when: whenLabel })}
        </p>
      )}
    </div>
  )
}

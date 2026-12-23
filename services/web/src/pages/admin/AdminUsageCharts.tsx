import { useTranslation } from 'react-i18next'
import type { UsageDayCount } from '../../api'
import { Icon, type IconName } from '../../components/Icon'

export type UsageSegment = {
  key: string
  label: string
  value: number
  tone: string
  icon?: IconName
}

type Format = (value: number) => string

/** Labeled horizontal bars; `max` defaults to the largest row. */
export function UsageBars({
  segments,
  format,
  max,
}: {
  segments: UsageSegment[]
  format: Format
  max?: number
}) {
  const { t } = useTranslation()
  const top = max ?? Math.max(0, ...segments.map((s) => s.value))
  if (top <= 0 || segments.every((s) => s.value <= 0)) {
    return <p className="admin-usage-empty">{t('adminUsageNone')}</p>
  }
  return (
    <ul className="admin-usage-bars">
      {segments.map((s) => (
        <li key={s.key} className="admin-usage-bar" data-tone={s.tone}>
          <span className="admin-usage-bar-label">
            {s.icon && <Icon name={s.icon} size={14} />}
            <span>{s.label}</span>
          </span>
          <span className="admin-usage-bar-track" aria-hidden="true">
            <span
              className="admin-usage-bar-fill"
              style={{ inlineSize: `${Math.max(s.value > 0 ? 4 : 0, (s.value / top) * 100)}%` }}
            />
          </span>
          <span className="admin-usage-bar-count">{format(s.value)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Proportional stacked bar with a legend, for mixes that add up to a whole. */
export function UsageMix({ segments, format }: { segments: UsageSegment[]; format: Format }) {
  const { t } = useTranslation()
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  if (total <= 0) {
    return <p className="admin-usage-empty">{t('adminUsageNone')}</p>
  }
  return (
    <div className="admin-usage-mix">
      <div
        className="admin-usage-mix-track"
        role="img"
        aria-label={segments.map((s) => `${s.label}: ${format(s.value)}`).join(', ')}
      >
        {segments.map((s) =>
          s.value > 0 ? (
            <span
              key={s.key}
              className="admin-usage-mix-slice"
              data-tone={s.tone}
              style={{ inlineSize: `${(s.value / total) * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <ul className="admin-usage-mix-legend">
        {segments.map((s) => (
          <li key={s.key} data-tone={s.tone}>
            <span className="admin-usage-mix-swatch" aria-hidden="true" />
            <span className="admin-usage-mix-name">{s.label}</span>
            <span className="admin-usage-mix-count">{format(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const TREND_W = 320
const TREND_H = 100
const TREND_PAD = 6
/** Past a month the dots crowd the line, so only the area is drawn. */
const MAX_DOTS = 31

/** Daily area chart; dots are HTML so they stay round while the SVG stretches. */
export function UsageTrend({
  days,
  label,
  locale,
  format,
}: {
  days: UsageDayCount[]
  label: string
  locale: string
  format: Format
}) {
  const max = Math.max(0, ...days.map((day) => day.count))
  const dayLabel = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
  const step = days.length <= 1 ? 0 : (TREND_W - TREND_PAD * 2) / (days.length - 1)
  const points = days.map((day, index) => ({
    ...day,
    x: TREND_PAD + index * step,
    y: TREND_H - TREND_PAD - (max > 0 ? day.count / max : 0) * (TREND_H - TREND_PAD * 2),
  }))
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const base = TREND_H - TREND_PAD
  const area =
    points.length > 0
      ? `${line} L${points[points.length - 1].x.toFixed(1)} ${base} L${points[0].x.toFixed(1)} ${base} Z`
      : ''
  const middle = days[Math.floor((days.length - 1) / 2)]

  return (
    <figure className="admin-usage-trend">
      <div
        className="admin-usage-trend-plot"
        role="img"
        aria-label={label}
        title={days.map((day) => `${dayLabel(day.day)}: ${format(day.count)}`).join('\n')}
      >
        <svg viewBox={`0 0 ${TREND_W} ${TREND_H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="admin-usage-trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop className="admin-usage-trend-stop" offset="0%" stopOpacity="0.32" />
              <stop className="admin-usage-trend-stop" offset="100%" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[TREND_PAD, TREND_H / 2, base].map((y) => (
            <line
              key={y}
              className="admin-usage-trend-grid"
              x1="0"
              x2={TREND_W}
              y1={y}
              y2={y}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill="url(#admin-usage-trend-fill)" />
          <path className="admin-usage-trend-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {days.length <= MAX_DOTS &&
          points.map((p) =>
            p.count > 0 ? (
              <span
                key={p.day}
                className="admin-usage-trend-point"
                style={{ left: `${(p.x / TREND_W) * 100}%`, top: `${(p.y / TREND_H) * 100}%` }}
                title={`${dayLabel(p.day)}: ${format(p.count)}`}
              />
            ) : null,
          )}
      </div>
      <figcaption className="admin-usage-trend-axis">
        <span>{dayLabel(days[0].day)}</span>
        {days.length > 2 && <span>{dayLabel(middle.day)}</span>}
        <span>{dayLabel(days[days.length - 1].day)}</span>
      </figcaption>
    </figure>
  )
}

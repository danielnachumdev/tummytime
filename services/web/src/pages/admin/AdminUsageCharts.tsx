import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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

const CHART_HEIGHT = 176
/** Past a month the dots crowd the line, so only the area is drawn. */
const MAX_DOTS = 31

type TrendRow = {
  day: string
  label: string
  fullLabel: string
  count: number
}

type TooltipEntry = {
  payload?: TrendRow
}

/** Round steps (1/2/5 × 10ⁿ) so the axis reads 0 / 50 / 100 rather than the raw peak. */
export function niceCountTicks(maxCount: number): number[] {
  const peak = Math.max(0, Math.ceil(maxCount))
  if (peak <= 0) return [0, 1]
  const raw = Math.max(peak / 4, 1)
  const exponent = Math.floor(Math.log10(raw))
  const fraction = raw / 10 ** exponent
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  const step = Math.max(1, Math.round(nice * 10 ** exponent))
  const top = Math.ceil(peak / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= top; value += step) ticks.push(value)
  return ticks
}

export function formatAxisTick(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    notation: Math.abs(value) >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(value)
}

function dayLabels(day: string, locale: string) {
  const at = new Date(`${day}T00:00:00Z`)
  return {
    label: at.toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    fullLabel: at.toLocaleDateString(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }),
  }
}

/** Measure the plot; a fallback size covers the first paint and zero-size test DOMs. */
function usePlotSize(fallbackWidth: number, fallbackHeight: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: fallbackWidth, height: fallbackHeight })
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => {
      const width = node.clientWidth
      const height = node.clientHeight
      if (width > 0 && height > 0) setSize({ width, height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, size }
}

function axisDayTicks(rows: TrendRow[]): string[] {
  if (rows.length <= 8) return rows.map((row) => row.label)
  const middle = rows[Math.floor((rows.length - 1) / 2)]
  return [rows[0].label, middle.label, rows[rows.length - 1].label]
}

function TrendDot({
  cx,
  cy,
  payload,
}: {
  cx?: number
  cy?: number
  payload?: TrendRow
}) {
  if (cx == null || cy == null || !payload || payload.count <= 0) return null
  return (
    <circle
      className="admin-usage-trend-point"
      cx={cx}
      cy={cy}
      r={3.5}
      fill="var(--brand)"
      stroke="var(--surface-solid)"
      strokeWidth={1.5}
    />
  )
}

/** Hover and tap readout: localized day plus the formatted count. */
export function UsageTrendTooltip({
  active,
  payload,
  locale,
  format,
  countLabel,
}: {
  active?: boolean
  payload?: readonly TooltipEntry[]
  locale: string
  format: Format
  countLabel: string
}) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="admin-usage-trend-tooltip" dir={locale.startsWith('he') ? 'rtl' : 'ltr'}>
      <p className="admin-usage-trend-tooltip-day">{row.fullLabel}</p>
      <p className="admin-usage-trend-tooltip-count">
        <span>{countLabel}</span>
        <strong>{format(row.count)}</strong>
      </p>
    </div>
  )
}

/** Daily area chart with a magnitude axis and a hover/tap tooltip. */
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
  const { t } = useTranslation()
  const fillId = useId().replace(/:/g, '')
  const rows = useMemo<TrendRow[]>(
    () =>
      days.map((day) => ({
        ...day,
        ...dayLabels(day.day, locale),
      })),
    [days, locale],
  )
  const max = Math.max(0, ...days.map((day) => day.count))
  const ticks = niceCountTicks(max)
  const yTop = ticks[ticks.length - 1] ?? 1
  const showDots = days.length <= MAX_DOTS
  const xTicks = axisDayTicks(rows)
  const countLabel = t('adminUsageCareEvents')
  const { ref, size } = usePlotSize(320, CHART_HEIGHT)

  return (
    <figure className="admin-usage-trend" dir="ltr">
      <div className="admin-usage-trend-plot" role="img" aria-label={label} ref={ref}>
        <AreaChart
          data={rows}
          width={size.width}
          height={size.height}
          margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.32} />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            ticks={xTicks}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            interval={0}
            minTickGap={8}
          />
          <YAxis
            allowDecimals={false}
            width={44}
            ticks={ticks}
            domain={[0, yTop]}
            tickFormatter={(value: number) => formatAxisTick(value, locale)}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: 'var(--line-strong)', strokeDasharray: '3 3' }}
            content={(props) => (
              <UsageTrendTooltip
                active={props.active}
                payload={props.payload as readonly TooltipEntry[] | undefined}
                locale={locale}
                format={format}
                countLabel={countLabel}
              />
            )}
            wrapperStyle={{ outline: 'none' }}
          />
          <Area
            type="linear"
            dataKey="count"
            stroke="var(--brand)"
            strokeWidth={2.25}
            fill={`url(#${fillId})`}
            fillOpacity={1}
            dot={showDots ? <TrendDot /> : false}
            activeDot={{ r: 5, fill: 'var(--brand)', stroke: 'var(--surface-solid)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </div>
      <table className="visually-hidden">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{t('adminUsageChartDay')}</th>
            <th scope="col">{countLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.day}>
              <th scope="row">{row.fullLabel}</th>
              <td>{format(row.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

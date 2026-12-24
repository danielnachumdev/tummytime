import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { CareEvent } from '../api'
import { CARE_KINDS, type CareKind, type CareKindMeta } from '../lib/careKinds'
import {
  buildCareActivitySeries,
  type StatsWindow,
} from '../lib/careActivitySeries'
import { EmptyState } from './Feedback'
import './CareActivityChart.css'

const CHART_HEIGHT = 200

const KIND_COLORS: Record<CareKind, string> = {
  feed_left: 'var(--tone-feed-left)',
  feed_right: 'var(--tone-feed-right)',
  feed_bottle: 'var(--tone-feed-bottle)',
  pee: 'var(--tone-pee)',
  poop: 'var(--tone-poop)',
  sleep: 'var(--tone-sleep)',
  wakeup: 'var(--tone-wakeup)',
  tummytime: 'var(--tone-tummytime)',
  diaper_dry: 'var(--tone-diaper-dry)',
  solids: 'var(--tone-solids)',
  bath: 'var(--tone-bath)',
  temperature: 'var(--tone-temperature)',
  medication: 'var(--tone-medication)',
  vaccine: 'var(--tone-vaccine)',
}

type Props = {
  events: CareEvent[]
  window: StatsWindow
  kinds?: CareKindMeta[]
}

export function CareActivityChart({ events, window, kinds = CARE_KINDS }: Props) {
  const { t, i18n } = useTranslation()
  const rows = useMemo(
    () => buildCareActivitySeries(events, window, i18n.language),
    [events, window, i18n.language],
  )
  const hasData = rows.some((r) => r.total > 0)

  if (!hasData) {
    return (
      <EmptyState
        icon="clock"
        title={t('activityChartEmpty')}
        body={t('activityChartEmptyHint')}
      />
    )
  }

  const tickInterval = window === 'today' ? 3 : window === '30d' ? 4 : 0

  return (
    <div className="care-activity-chart">
      <div
        className="care-activity-chart-plot"
        role="img"
        aria-label={t('activityChartAria', {
          window: t(window === 'today' ? 'today' : window === '7d' ? 'last7' : 'last30'),
        })}
      >
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={rows} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap="18%">
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
              interval={tickInterval}
              minTickGap={8}
            />
            <YAxis
              allowDecimals={false}
              width={36}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, 'auto']}
            />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)' }}
              contentStyle={{
                background: 'var(--surface-solid)',
                border: '1px solid var(--line)',
                borderRadius: '0.5rem',
                color: 'var(--ink)',
                fontSize: 12,
              }}
              labelStyle={{ color: 'var(--ink-2)', fontWeight: 600, marginBottom: 4 }}
              formatter={(value, name) => {
                const kind = CARE_KINDS.find((k) => k.kind === name)
                const n = typeof value === 'number' ? value : Number(value)
                return [n, kind ? t(kind.labelKey) : String(name)]
              }}
            />
            {kinds.map((k) => (
              <Bar
                key={k.kind}
                dataKey={k.kind}
                stackId="care"
                fill={KIND_COLORS[k.kind]}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="care-activity-legend" aria-hidden="true">
        {kinds.map((k) => (
          <li key={k.kind} className="care-activity-legend-item">
            <span className="care-activity-swatch" style={{ background: KIND_COLORS[k.kind] }} />
            {t(k.labelKey)}
          </li>
        ))}
      </ul>
    </div>
  )
}

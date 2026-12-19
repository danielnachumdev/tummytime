import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { GrowthPoint } from '../lib/growthStory'
import { parseApiDate } from '../lib/format'
import './GrowthStoryChart.css'

function chartDayLabel(at: string, language: string): string {
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(parseApiDate(at))
}

const CHART_HEIGHT = 180

type Props = {
  points: GrowthPoint[]
  unit: string
  ariaLabel: string
  language: string
}

export function GrowthStoryChart({ points, unit, ariaLabel, language }: Props) {
  const { t } = useTranslation()
  const rows = useMemo(
    () =>
      points.map((point) => ({
        at: point.at,
        label: chartDayLabel(point.at, language),
        value: point.value,
      })),
    [points, language],
  )

  if (rows.length < 2) return null

  return (
    <div className="growth-story-chart" dir="ltr">
      <div className="growth-story-chart-plot" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <LineChart data={rows} margin={{ top: 8, right: 18, left: -8, bottom: 4 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
              interval={rows.length > 5 ? 'preserveStartEnd' : 0}
              minTickGap={8}
            />
            <YAxis
              width={40}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
            />
            <Tooltip
              cursor={{ stroke: 'var(--line-strong)' }}
              contentStyle={{
                background: 'var(--surface-solid)',
                border: '1px solid var(--line)',
                borderRadius: '0.5rem',
                color: 'var(--ink)',
                fontSize: 12,
              }}
              labelStyle={{ color: 'var(--ink-2)', fontWeight: 600, marginBottom: 4 }}
              formatter={(value) => {
                const n = typeof value === 'number' ? value : Number(value)
                return [`${n} ${unit}`, t('growthStoryChartValue')]
              }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="var(--brand)"
              strokeWidth={2.4}
              dot={{ r: 4, fill: 'var(--brand)', stroke: 'var(--surface-solid)', strokeWidth: 1.5 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  formatAxisTick,
  niceCountTicks,
  UsageTrend,
  UsageTrendTooltip,
} from '../../src/pages/admin/AdminUsageCharts'

const days = [
  { day: '2026-03-28', count: 12 },
  { day: '2026-03-29', count: 40 },
  { day: '2026-03-30', count: 87 },
  { day: '2026-03-31', count: 24 },
]

function format(value: number) {
  return String(value)
}

describe('admin usage trend', () => {
  it('uses round Y-axis steps and compact labels for large counts', () => {
    expect(niceCountTicks(87)).toEqual([0, 50, 100])
    expect(niceCountTicks(4)).toEqual([0, 1, 2, 3, 4])
    expect(formatAxisTick(1500, 'en')).toMatch(/1\.5K|1500/)
  })

  it('renders Y-axis ticks for the given daily counts', () => {
    render(<UsageTrend days={days} label="Care events per day" locale="en" format={format} />)
    const chart = screen.getByRole('img', { name: 'Care events per day' })
    const labels = [...chart.querySelectorAll('text')].map((node) => node.textContent)
    expect(labels).toEqual(expect.arrayContaining(['0', '50', '100']))
    expect(chart.querySelectorAll('.admin-usage-trend-point')).toHaveLength(4)
    expect(screen.getByRole('table', { name: 'Care events per day' }).textContent).toContain('87')
  })

  it('shows the localized date and count in the tooltip', () => {
    render(
      <UsageTrendTooltip
        active
        locale="en"
        format={format}
        countLabel="Care events"
        payload={[
          {
            payload: {
              day: '2026-03-30',
              label: 'Mar 30',
              fullLabel: 'Mon, Mar 30',
              count: 87,
            },
          },
        ]}
      />,
    )
    expect(screen.getByText('Mon, Mar 30')).toBeTruthy()
    expect(screen.getByText('Care events')).toBeTruthy()
    expect(screen.getByText('87')).toBeTruthy()
  })

  it('shows the tooltip date and count on hover', async () => {
    const rect = {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 176,
      right: 320,
      width: 320,
      height: 176,
      toJSON() {
        return {}
      },
    }
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = () => rect
    try {
      render(<UsageTrend days={days} label="Care events per day" locale="en" format={format} />)
      const chart = screen.getByRole('img', { name: 'Care events per day' })
      const surface = chart.querySelector('.recharts-wrapper') as HTMLElement
      fireEvent.mouseMove(surface, { clientX: 200, clientY: 70 })
      await waitFor(() => {
        expect(chart.textContent).toMatch(/Mar 30|Mon, Mar 30/)
        expect(chart.querySelector('.admin-usage-trend-tooltip')?.textContent).toContain('87')
      })
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original
    }
  })
})

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GrowthStoryChart } from '../../src/components/GrowthStoryChart'

describe('GrowthStoryChart', () => {
  it('skips a trendline until two points exist', () => {
    const { container } = render(
      <GrowthStoryChart
        points={[{ at: '2026-02-20T09:00:00Z', value: 4.1, percentile: 40 }]}
        unit="kg"
        ariaLabel="Weight trend from first to latest measurement"
        language="en"
      />,
    )
    expect(container.querySelector('.growth-story-chart')).toBeNull()
  })

  it('renders a labeled trend plot for two or more points', () => {
    render(
      <GrowthStoryChart
        points={[
          { at: '2026-01-15', value: 3.2, percentile: null },
          { at: '2026-02-20T09:00:00Z', value: 4.1, percentile: 40 },
        ]}
        unit="kg"
        ariaLabel="Weight trend from first to latest measurement"
        language="en"
      />,
    )
    expect(screen.getByRole('img', { name: 'Weight trend from first to latest measurement' })).toBeTruthy()
  })
})

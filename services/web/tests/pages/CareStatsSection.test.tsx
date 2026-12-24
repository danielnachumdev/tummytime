import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CareStatsSection } from '../../src/pages/log/CareStatsSection'
import { AppProviders } from '../helpers/render'
import { emptyStats } from '../helpers/fixtures'
import type { CareEvent } from '../../src/api'

function event(id: number, kind: string): CareEvent {
  return {
    id,
    baby_id: 7,
    kind,
    recorded_at: new Date().toISOString(),
    duration_seconds: kind === 'sleep' ? 3600 : null,
    notes: null,
    reporter_user_id: 1,
    reporter_display_name: 'Parent One',
  }
}

describe('CareStatsSection', () => {
  it('uses paired diaper_changes instead of adding pee and poop', () => {
    render(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { pee: 1, poop: 1 },
            diaper_changes: 1,
          }}
          events={[]}
          statsWindow="today"
          onWindow={() => undefined}
        />
      </AppProviders>,
    )
    const diapers = screen.getByText('Diapers').closest('.stat')
    expect(diapers?.textContent).toContain('1')
    expect(diapers?.textContent).not.toContain('2')
  })

  it('filters stats tiles and visuals by sleep, diaper, and feed', () => {
    const onKindFilter = vi.fn()
    const events = [
      event(1, 'sleep'),
      event(2, 'wakeup'),
      event(3, 'pee'),
      event(4, 'feed_left'),
      event(5, 'solids'),
    ]
    const { rerender } = render(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { sleep: 1, wakeup: 1, pee: 1, feed_left: 1, solids: 1 },
            sleep_duration_seconds: 3600,
            awake_seconds: 600,
          }}
          events={events}
          statsWindow="today"
          onWindow={() => undefined}
          kindFilter="sleep"
          onKindFilter={onKindFilter}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('radio', { name: 'Sleep' })).toBeTruthy()
    expect(screen.getAllByText('Sleep').some((el) => el.closest('.stat'))).toBe(true)
    expect(screen.queryByText('Diapers')).toBeNull()
    expect(screen.queryByText('Feeds')).toBeNull()
    expect(screen.queryByText('Pee')).toBeNull()
    expect(screen.getAllByText('Wakeup').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('radio', { name: 'Feed' }))
    expect(onKindFilter).toHaveBeenCalledWith('feed')

    rerender(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { sleep: 1, wakeup: 1, pee: 1, feed_left: 1, solids: 1 },
          }}
          events={events}
          statsWindow="today"
          onWindow={() => undefined}
          kindFilter="feed"
          onKindFilter={onKindFilter}
        />
      </AppProviders>,
    )
    expect(screen.getAllByText('Feeds').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Solids').length).toBeGreaterThan(0)
    expect(screen.queryByText('Wakeup')).toBeNull()
    expect(screen.queryByText('Pee')).toBeNull()

    rerender(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { sleep: 1, wakeup: 1, pee: 1, diaper_dry: 1, feed_left: 1 },
            diaper_changes: 1,
          }}
          events={[...events, event(6, 'diaper_dry')]}
          statsWindow="today"
          onWindow={() => undefined}
          kindFilter="diaper"
          onKindFilter={onKindFilter}
        />
      </AppProviders>,
    )
    expect(screen.getAllByText('Diapers').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Dry diaper').length).toBeGreaterThan(0)
    expect(screen.queryByText('Feeds')).toBeNull()

    rerender(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { sleep: 1, wakeup: 1, pee: 1, feed_left: 1, solids: 1 },
          }}
          events={events}
          statsWindow="today"
          onWindow={() => undefined}
          kindFilter="all"
          onKindFilter={onKindFilter}
        />
      </AppProviders>,
    )
    expect(screen.getAllByText('Feeds').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Diapers').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pee').length).toBeGreaterThan(0)
  })
})

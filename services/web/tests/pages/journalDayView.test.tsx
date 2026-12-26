import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CareEvent } from '../../src/api'
import { JournalDayView } from '../../src/pages/log/JournalDayView'
import { setActiveTimeZone } from '../../src/lib/timezone'
import { AppProviders } from '../helpers/render'

afterEach(() => {
  setActiveTimeZone(null)
})

const now = new Date('2026-03-15T16:00:00Z')

function event(id: number, kind: string, recordedAt: string): CareEvent {
  return {
    id,
    baby_id: 7,
    kind,
    recorded_at: recordedAt,
    duration_seconds: kind === 'sleep' ? 3600 : null,
    notes: 'Demo note',
    reporter_user_id: 1,
    reporter_display_name: 'Parent One',
  }
}

describe('JournalDayView', () => {
  it('opens entry details with edit and delete', () => {
    setActiveTimeZone('UTC')
    const onDelete = vi.fn()
    const onSave = vi.fn(async () => {})
    render(
      <AppProviders>
        <JournalDayView
          events={[event(11, 'pee', '2026-03-15T10:00:00Z')]}
          day="2026-03-15"
          view="timeline"
          now={now}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={onDelete}
          onSave={onSave}
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Pee, 10:00 AM' }))
    expect(screen.getByRole('dialog', { name: 'Entry details' })).toBeTruthy()
    expect(screen.getByText('Parent One')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalled()
  })

  it('disables next on today and shows the list view', () => {
    setActiveTimeZone('UTC')
    const onDayChange = vi.fn()
    const onViewChange = vi.fn()
    render(
      <AppProviders>
        <JournalDayView
          events={[event(11, 'pee', '2026-03-15T10:00:00Z')]}
          day="2026-03-15"
          view="list"
          now={now}
          onDayChange={onDayChange}
          onViewChange={onViewChange}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    expect((screen.getByRole('button', { name: 'Next day' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(onDayChange).toHaveBeenCalledWith('2026-03-14')
    expect(screen.getByRole('list', { name: 'Care entries for this day' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Timeline' }))
    expect(onViewChange).toHaveBeenCalledWith('timeline')
  })

  it('hides other kinds on the timeline and list, then restores them with All', () => {
    setActiveTimeZone('UTC')
    const events = [
      event(11, 'pee', '2026-03-15T10:00:00Z'),
      event(12, 'sleep', '2026-03-15T11:00:00Z'),
      event(13, 'feed_bottle', '2026-03-15T12:00:00Z'),
      event(14, 'solids', '2026-03-15T13:00:00Z'),
      event(15, 'wakeup', '2026-03-15T14:00:00Z'),
      event(16, 'diaper_dry', '2026-03-15T15:00:00Z'),
    ]
    const onKindFilterChange = vi.fn()
    const { rerender } = render(
      <AppProviders>
        <JournalDayView
          events={events}
          day="2026-03-15"
          view="timeline"
          now={now}
          kindFilter="sleep"
          onKindFilterChange={onKindFilterChange}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('radio', { name: 'All' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sleep, 11:00 AM' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Wakeup, 02:00 PM' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pee, 10:00 AM' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Bottle, 12:00 PM' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Diaper' }))
    expect(onKindFilterChange).toHaveBeenCalledWith('diaper')

    rerender(
      <AppProviders>
        <JournalDayView
          events={events}
          day="2026-03-15"
          view="list"
          now={now}
          kindFilter="feed"
          onKindFilterChange={onKindFilterChange}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    const list = screen.getByRole('list', { name: 'Care entries for this day' })
    expect(list.textContent).toContain('Bottle')
    expect(list.textContent).toContain('Solids')
    expect(list.textContent).not.toContain('Pee')
    expect(list.textContent).not.toContain('Sleep')

    rerender(
      <AppProviders>
        <JournalDayView
          events={events}
          day="2026-03-15"
          view="list"
          now={now}
          kindFilter="diaper"
          onKindFilterChange={onKindFilterChange}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('list', { name: 'Care entries for this day' }).textContent).toContain(
      'Dry diaper',
    )
    expect(screen.getByRole('list', { name: 'Care entries for this day' }).textContent).not.toContain(
      'Bottle',
    )

    rerender(
      <AppProviders>
        <JournalDayView
          events={events}
          day="2026-03-15"
          view="list"
          now={now}
          kindFilter="all"
          onKindFilterChange={onKindFilterChange}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    const allList = screen.getByRole('list', { name: 'Care entries for this day' })
    expect(allList.textContent).toContain('Pee')
    expect(allList.textContent).toContain('Sleep')
    expect(allList.textContent).toContain('Bottle')
  })

  it('sizes a finished sleep block to its span instead of the rest of the day', () => {
    setActiveTimeZone('UTC')
    const finished: CareEvent = {
      ...event(21, 'sleep', '2026-03-15T10:00:00Z'),
      duration_seconds: null,
    }
    render(
      <AppProviders>
        <JournalDayView
          events={[finished]}
          day="2026-03-15"
          view="timeline"
          now={now}
          onDayChange={() => {}}
          onViewChange={() => {}}
          onDelete={() => {}}
          onSave={async () => {}}
        />
      </AppProviders>,
    )
    const block = screen.getByRole('button', { name: 'Sleep, 10:00 AM' })
    const height = Number.parseFloat(block.style.height)
    expect(height).toBeLessThan(12)
  })
})

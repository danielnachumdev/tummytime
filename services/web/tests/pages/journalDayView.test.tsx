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
})

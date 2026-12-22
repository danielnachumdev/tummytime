import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AddBabyForm } from '../../src/components/AddBabyForm'
import { CareActivityChart } from '../../src/components/CareActivityChart'
import { CareDayTimeline } from '../../src/components/CareDayTimeline'
import { DiaryTimeline } from '../../src/components/DiaryTimeline'
import { QuickLogButtons } from '../../src/components/QuickLogButtons'
import { SleepDayTotals } from '../../src/components/SleepDayTotals'
import { FeedTimerBanner } from '../../src/components/FeedTimerBanner'
import { SleepTimerBanner } from '../../src/components/SleepTimerBanner'
import { AppProviders } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoEvent, emptyStats } from '../helpers/fixtures'
import { QUICK_LOG_KINDS } from '../../src/lib/careKinds'
import { afterEach } from 'vitest'
import { jsonResponse } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('care widgets', () => {
  it('logs a care kind and shows counts', () => {
    const onLog = vi.fn()
    render(
      <QuickLogButtons
        stats={{
          ...emptyStats,
          counts: { pee: 2 },
          hours_since: { pee: 1.5 },
        }}
        kinds={QUICK_LOG_KINDS}
        onLog={onLog}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
    expect(onLog).toHaveBeenCalledWith('pee')
  })

  it('disables tiles while a tummy timer runs', () => {
    render(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        tummytimeElapsedSeconds={12}
        onLog={vi.fn()}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Tummy time/ })).toHaveProperty('disabled', true)
  })

  it('shows a running sleep session and lets wakeup stop it', () => {
    const onLog = vi.fn()
    render(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        sleepElapsedSeconds={75}
        onLog={onLog}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Sleep/ })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: /Wakeup/ }))
    expect(onLog).toHaveBeenCalledWith('wakeup')
    expect(screen.getByText('Tap to wake')).toBeTruthy()
  })

  it('shows timer-mode feed tiles and lets a running feed stop or switch', () => {
    const onLog = vi.fn()
    const { rerender } = render(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        feedTimerMode
        onLog={onLog}
        showCounts={false}
      />,
    )
    expect(screen.getAllByText('Tap to start').length).toBeGreaterThan(2)
    rerender(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        feedTimerMode
        feedRunningKind="feed_left"
        feedElapsedSeconds={75}
        onLog={onLog}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Left breast/ })).toHaveProperty('disabled', false)
    expect(screen.getAllByText('Tap to switch')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /Left breast/ }))
    expect(onLog).toHaveBeenCalledWith('feed_left')
  })

  it('shows a running feed banner with an optional bottle amount', () => {
    const onStop = vi.fn()
    const onCancel = vi.fn()
    render(
      <FeedTimerBanner
        timer={{
          baby_id: 7,
          kind: 'feed_bottle',
          started_at: '2026-03-15T10:00:00Z',
          started_by_user_id: 1,
          started_by_display_name: 'Parent One',
          feed_event_id: 41,
        }}
        elapsedSeconds={75}
        onStop={onStop}
        onCancel={onCancel}
      />,
    )
    expect(screen.getByText('Bottle in progress')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Optional'), { target: { value: '90' } })
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onStop).toHaveBeenCalledWith(90)
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows today sleep totals and a running sleep banner', () => {
    const onWake = vi.fn()
    const onCancel = vi.fn()
    render(
      <>
        <SleepDayTotals
          stats={{ ...emptyStats, sleep_duration_seconds: 5400, awake_seconds: 1800 }}
        />
        <SleepTimerBanner
          timer={{
            baby_id: 7,
            started_at: '2026-03-15T10:00:00Z',
            started_by_user_id: 1,
            started_by_display_name: 'Parent One',
            sleep_event_id: 31,
          }}
          elapsedSeconds={75}
          onWake={onWake}
          onCancel={onCancel}
        />
      </>,
    )
    expect(screen.getByText('1h 30m')).toBeTruthy()
    expect(screen.getByText('Sleeping')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Wake' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onWake).toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows empty chart and day timeline states', () => {
    render(
      <>
        <CareActivityChart events={[]} window="today" />
        <CareDayTimeline events={[]} window="7d" />
      </>,
    )
    expect(screen.getByText('No chart data yet')).toBeTruthy()
    expect(screen.getByText('No timeline marks yet')).toBeTruthy()
  })

  it('edits a diary event and supports empty history', async () => {
    const onSave = vi.fn(async () => {})
    const onDelete = vi.fn()
    const { rerender } = render(
      <DiaryTimeline events={[]} onDelete={onDelete} onSave={onSave} />,
    )
    expect(screen.getByText('Nothing logged yet')).toBeTruthy()
    rerender(<DiaryTimeline events={[demoEvent]} onDelete={onDelete} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: /Edit/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalled()
  })

  it('creates a demo baby from the add form', async () => {
    const onCreated = vi.fn()
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/babies' && init?.method === 'POST') return jsonResponse({ id: 7, name: 'Demo Baby' })
        return undefined
      },
    })
    render(
      <AppProviders>
        <AddBabyForm onCreated={onCreated} />
      </AppProviders>,
    )
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    await screen.findByLabelText('English name')
    expect(onCreated).toHaveBeenCalled()
  })
})

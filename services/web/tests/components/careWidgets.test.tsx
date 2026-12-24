import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AddBabyForm } from '../../src/components/AddBabyForm'
import { CareActivityChart } from '../../src/components/CareActivityChart'
import { CareDayTimeline } from '../../src/components/CareDayTimeline'
import { QuickLogButtons } from '../../src/components/QuickLogButtons'
import { SleepDayTotals } from '../../src/components/SleepDayTotals'
import { FeedTimerBanner } from '../../src/components/FeedTimerBanner'
import { SleepTimerBanner } from '../../src/components/SleepTimerBanner'
import { AppProviders } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { emptyStats } from '../helpers/fixtures'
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

  it('shows nursing timer tiles and keeps bottle as a timestamp', () => {
    const onLog = vi.fn()
    const { rerender } = render(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        onLog={onLog}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Left breast/ }).textContent).toContain('Tap to start')
    expect(screen.getByRole('button', { name: /Right breast/ }).textContent).toContain('Tap to start')
    expect(screen.getByRole('button', { name: /Bottle/ }).textContent).not.toContain('Tap to start')
    rerender(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        feedRunningKind="feed_left"
        feedElapsedSeconds={75}
        onLog={onLog}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Left breast/ })).toHaveProperty('disabled', false)
    expect(screen.getAllByText('Tap to switch')).toHaveLength(1)
    expect(screen.getByRole('button', { name: /Bottle/ }).textContent).not.toContain('Tap to switch')
    fireEvent.click(screen.getByRole('button', { name: /Left breast/ }))
    expect(onLog).toHaveBeenCalledWith('feed_left')
  })

  it('shows a running feed banner with a required bottle amount', () => {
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
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByPlaceholderText('Required'), { target: { value: '90' } })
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

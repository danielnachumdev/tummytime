import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useQuickLog } from '../../src/hooks/useQuickLog'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useQuickLog', () => {
  it('creates a care event and offers undo', async () => {
    const onChange = vi.fn()
    stubFetch((_url, init) => {
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      return jsonResponse({
        id: 11,
        baby_id: 7,
        kind: 'pee',
        recorded_at: '2026-03-15T10:00:00Z',
        duration_seconds: null,
        notes: null,
        reporter_user_id: 1,
        reporter_display_name: 'Parent One',
      })
    })
    const { result } = renderHook(() => useQuickLog(7, onChange), { wrapper: AppProviders })
    await act(async () => {
      await result.current.log('pee')
    })
    expect(onChange).toHaveBeenCalled()
    expect(result.current.busyKind).toBeNull()
    await waitFor(() => {
      expect(document.querySelector('.toast-action')).toBeTruthy()
    })
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.toast-action')?.click()
    })
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2))
  })

  it('starts the shared timer for tummy time and no-ops without a baby', async () => {
    const startTimer = vi.fn(async () => {})
    const { result, rerender } = renderHook(
      ({ babyId }) => useQuickLog(babyId, vi.fn(), startTimer),
      { wrapper: AppProviders, initialProps: { babyId: 7 as number | null } },
    )
    await act(async () => {
      await result.current.log('tummytime')
    })
    expect(startTimer).toHaveBeenCalled()

    rerender({ babyId: null })
    await act(async () => {
      await result.current.log('pee')
    })
    expect(startTimer).toHaveBeenCalledTimes(1)
  })

  it('starts and stops a sleep session from the sleep and wakeup tiles', async () => {
    const startSleep = vi.fn(async () => {})
    const stopSleep = vi.fn(async () => {})
    const { result } = renderHook(
      () =>
        useQuickLog(7, vi.fn(), {
          onStartSleepTimer: startSleep,
          onStopSleepTimer: stopSleep,
          sleepRunning: true,
        }),
      { wrapper: AppProviders },
    )
    await act(async () => {
      await result.current.log('sleep', '2026-03-15T10:00:00.000Z')
    })
    expect(startSleep).toHaveBeenCalledWith('2026-03-15T10:00:00.000Z')
    await act(async () => {
      await result.current.log('wakeup')
    })
    expect(stopSleep).toHaveBeenCalled()
  })

  it('starts, switches, and stops a nursing timer, and logs a bottle as a timestamp', async () => {
    const startFeed = vi.fn(async () => {})
    const stopFeed = vi.fn(async () => {})
    const onChange = vi.fn()
    stubFetch((_url, init) => {
      if (init?.method === 'POST') {
        return jsonResponse({
          id: 12,
          baby_id: 7,
          kind: 'feed_bottle',
          recorded_at: '2026-03-15T10:00:00Z',
          duration_seconds: null,
          notes: null,
          reporter_user_id: 1,
          reporter_display_name: 'Parent One',
        })
      }
      return jsonResponse({ status: 'deleted' })
    })
    const { result, rerender } = renderHook(
      ({ running }) =>
        useQuickLog(7, onChange, {
          feedRunningKind: running,
          onStartFeedTimer: startFeed,
          onStopFeedTimer: stopFeed,
        }),
      {
        wrapper: AppProviders,
        initialProps: { running: null as 'feed_left' | null },
      },
    )
    await act(async () => {
      await result.current.log('feed_left', '2026-03-15T10:00:00.000Z')
    })
    expect(startFeed).toHaveBeenCalledWith('feed_left', '2026-03-15T10:00:00.000Z')
    rerender({ running: 'feed_left' })
    await act(async () => {
      await result.current.log('feed_right')
    })
    expect(startFeed).toHaveBeenCalledWith('feed_right', undefined)
    await act(async () => {
      await result.current.log('feed_left', '2026-03-15T10:20:00.000Z')
    })
    expect(stopFeed).toHaveBeenCalledWith('2026-03-15T10:20:00.000Z')
    await act(async () => {
      await result.current.log('feed_bottle', undefined, { amount: 90, amount_unit: 'ml' })
    })
    expect(startFeed).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenCalled()
  })
})

import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSleepTimer } from '../../src/hooks/useSleepTimer'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

const timer = {
  baby_id: 7,
  started_at: '2026-03-15T10:00:00Z',
  started_by_user_id: 1,
  started_by_display_name: 'Parent One',
  sleep_event_id: 31,
}

describe('useSleepTimer', () => {
  it('loads, starts, stops, and cancels a shared sleep timer', async () => {
    let running = false
    stubFetch((url, init) => {
      if (url.endsWith('/sleep-timer') && init?.method !== 'POST') {
        return jsonResponse({ timer: running ? timer : null })
      }
      if (url.endsWith('/start')) {
        running = true
        return jsonResponse(timer)
      }
      if (url.endsWith('/stop')) {
        running = false
        return jsonResponse({
          sleep: {
            id: 31,
            baby_id: 7,
            kind: 'sleep',
            recorded_at: timer.started_at,
            duration_seconds: 300,
            notes: null,
            reporter_user_id: 1,
            reporter_display_name: 'Parent One',
          },
          wakeup: {
            id: 32,
            baby_id: 7,
            kind: 'wakeup',
            recorded_at: '2026-03-15T10:05:00Z',
            duration_seconds: null,
            notes: null,
            reporter_user_id: 1,
            reporter_display_name: 'Parent One',
          },
        })
      }
      if (url.endsWith('/cancel')) {
        running = false
        return jsonResponse({ status: 'ok' })
      }
      return jsonResponse({ status: 'deleted' })
    })
    const onLogged = vi.fn()
    const { result } = renderHook(() => useSleepTimer(7, onLogged), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.timer).toBeNull())
    await act(async () => {
      await result.current.start()
    })
    expect(result.current.timer?.sleep_event_id).toBe(31)
    await act(async () => {
      await result.current.stop()
    })
    expect(result.current.timer).toBeNull()
    await act(async () => {
      await result.current.start()
    })
    await act(async () => {
      await result.current.cancel()
    })
    expect(result.current.timer).toBeNull()
    expect(onLogged).toHaveBeenCalled()
  })
})

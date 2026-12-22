import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFeedTimer } from '../../src/hooks/useFeedTimer'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

const timer = {
  baby_id: 7,
  kind: 'feed_bottle' as const,
  started_at: '2026-03-15T10:00:00Z',
  started_by_user_id: 1,
  started_by_display_name: 'Parent One',
  feed_event_id: 41,
}

describe('useFeedTimer', () => {
  it('loads, starts, stops, and cancels a shared feed timer', async () => {
    let running = false
    stubFetch((url, init) => {
      if (url.endsWith('/feed-timer') && init?.method !== 'POST') {
        return jsonResponse({ timer: running ? timer : null })
      }
      if (url.endsWith('/start')) {
        running = true
        return jsonResponse(timer)
      }
      if (url.endsWith('/stop')) {
        running = false
        return jsonResponse({
          id: 41,
          baby_id: 7,
          kind: 'feed_bottle',
          recorded_at: timer.started_at,
          duration_seconds: 300,
          notes: null,
          amount: 90,
          amount_unit: 'ml',
          reporter_user_id: 1,
          reporter_display_name: 'Parent One',
        })
      }
      if (url.endsWith('/cancel')) {
        running = false
        return jsonResponse({ status: 'ok' })
      }
      return jsonResponse({ status: 'deleted' })
    })
    const onLogged = vi.fn()
    const { result } = renderHook(() => useFeedTimer(7, onLogged), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.timer).toBeNull())
    await act(async () => {
      await result.current.start('feed_bottle')
    })
    expect(result.current.timer?.feed_event_id).toBe(41)
    await act(async () => {
      await result.current.stop({ amount: 90 })
    })
    expect(result.current.timer).toBeNull()
    await act(async () => {
      await result.current.start('feed_bottle')
    })
    await act(async () => {
      await result.current.cancel()
    })
    expect(result.current.timer).toBeNull()
    expect(onLogged).toHaveBeenCalled()
  })
})

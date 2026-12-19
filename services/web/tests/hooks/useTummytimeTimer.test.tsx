import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTummytimeTimer } from '../../src/hooks/useTummytimeTimer'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useTummytimeTimer', () => {
  it('loads, starts, and stops a shared timer', async () => {
    stubFetch((url, init) => {
      if (url.endsWith('/tummytime-timer') && init?.method !== 'POST') {
        return jsonResponse({ timer: null })
      }
      if (url.endsWith('/start')) {
        return jsonResponse({
          baby_id: 7,
          started_at: '2026-03-15T10:00:00Z',
          started_by_user_id: 1,
          started_by_display_name: 'Parent One',
          notes: null,
        })
      }
      if (url.endsWith('/stop')) {
        return jsonResponse({
          id: 21,
          baby_id: 7,
          kind: 'tummytime',
          recorded_at: '2026-03-15T10:05:00Z',
          duration_seconds: 300,
          notes: null,
          reporter_user_id: 1,
          reporter_display_name: 'Parent One',
        })
      }
      return jsonResponse({ status: 'deleted' })
    })

    const onLogged = vi.fn()
    const { result } = renderHook(() => useTummytimeTimer(7, onLogged), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.timer).toBeNull())

    await act(async () => {
      await result.current.start()
    })
    expect(result.current.timer?.baby_id).toBe(7)

    await act(async () => {
      await result.current.stop()
    })
    expect(result.current.timer).toBeNull()
    expect(onLogged).toHaveBeenCalled()
  })

  it('toasts when a timer is already running', async () => {
    stubFetch((url, init) => {
      if (url.endsWith('/start')) {
        return jsonResponse({ detail: 'Timer already running' }, { status: 409, statusText: 'Conflict' })
      }
      if (url.endsWith('/tummytime-timer') && init?.method !== 'POST') {
        return jsonResponse({
          timer: {
            baby_id: 7,
            started_at: '2026-03-15T10:00:00Z',
            started_by_user_id: 1,
            started_by_display_name: 'Parent One',
            notes: null,
          },
        })
      }
      return jsonResponse({ timer: null })
    })
    const { result } = renderHook(() => useTummytimeTimer(7), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.timer?.baby_id).toBe(7))
    await act(async () => {
      await result.current.start()
    })
    expect(result.current.busy).toBe(false)
  })
})

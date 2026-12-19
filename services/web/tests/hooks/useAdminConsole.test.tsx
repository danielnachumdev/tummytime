import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAdminConsole } from '../../src/hooks/useAdminConsole'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useAdminConsole', () => {
  it('loads admin lists and reloads after a successful action', async () => {
    stubFetch(() => jsonResponse([]))
    const { result } = renderHook(() => useAdminConsole(), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(result.current.data?.users).toEqual([])

    let ran = false
    await act(async () => {
      const ok = await result.current.run('save', async () => {
        ran = true
      }, 'Saved')
      expect(ok).toBe(true)
    })
    expect(ran).toBe(true)
    expect(result.current.busy).toBeNull()
  })

  it('captures load and action errors', async () => {
    stubFetch(() => jsonResponse({ detail: 'Nope' }, { status: 500, statusText: 'Error' }))
    const { result } = renderHook(() => useAdminConsole(), { wrapper: AppProviders })
    await waitFor(() => expect(result.current.error).toBe('Nope'))

    stubFetch(() => jsonResponse([]))
    await act(async () => {
      await result.current.run('save', async () => {
        throw new Error('Could not save')
      })
    })
    expect(result.current.error).toBe('Could not save')
  })
})

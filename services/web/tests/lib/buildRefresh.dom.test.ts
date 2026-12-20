import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BUILD_HEADER,
  refreshIfStaleBuild,
  setBuildRefreshEffectsForTests,
} from '../../src/lib/buildRefresh'

afterEach(() => {
  document.body.innerHTML = ''
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setBuildRefreshEffectsForTests({})
})

function served(id: string): Response {
  return new Response('{}', { status: 200, headers: { [BUILD_HEADER]: id } })
}

describe('browser build refresh effects', () => {
  it('defers while a dialog is open or a field is focused', async () => {
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.appendChild(dialog)

    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return true
      },
      reload: async () => {
        calls.push('reload')
      },
    })
    // Restore the real editing detector by only overriding the pieces we need.
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return true
      },
      reload: async () => {
        calls.push('reload')
      },
      notify: () => calls.push('notify'),
    })

    // The helper above still uses the default editing() implementation.
    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual([])
  })

  it('drops workers and caches on a real reload path', async () => {
    const unregister = vi.fn(async () => true)
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistrations: async () => [{ unregister }],
      },
    })
    const keys = vi.fn(async () => ['old-shell'])
    const del = vi.fn(async () => true)
    vi.stubGlobal('caches', { keys, delete: del })
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })

    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: () => true,
      editing: () => false,
    })
    await refreshIfStaleBuild(served('b2'))
    expect(unregister).toHaveBeenCalled()
    expect(del).toHaveBeenCalledWith('old-shell')
    expect(reload).toHaveBeenCalled()
  })

  it('shows a stale-build notice once', async () => {
    vi.useFakeTimers()
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => 'b2',
    })
    await refreshIfStaleBuild(served('b2'))
    const notice = document.getElementById('tummytime-stale-build-notice')
    expect(notice?.getAttribute('role')).toBe('status')
    await refreshIfStaleBuild(served('b2'))
    expect(document.querySelectorAll('#tummytime-stale-build-notice')).toHaveLength(1)
    vi.advanceTimersByTime(20_000)
    expect(document.getElementById('tummytime-stale-build-notice')).toBeNull()
    vi.useRealTimers()
  })
})

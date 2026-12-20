import { afterEach, describe, expect, it } from 'vitest'
import {
  BUILD_HEADER,
  buildRefreshStep,
  refreshIfStaleBuild,
  setBuildRefreshEffectsForTests,
} from '../../src/lib/buildRefresh'

afterEach(() => {
  setBuildRefreshEffectsForTests({})
})

const base = { bundle: 'b1', served: 'b2', attempted: null, editing: false }

function served(id: string | null, status = 200): Response {
  const headers = id ? { [BUILD_HEADER]: id } : undefined
  return new Response('{}', { status, headers })
}

describe('buildRefreshStep', () => {
  it('stays inert when ids match or are missing', () => {
    expect(buildRefreshStep({ ...base, served: 'b1' })).toBe('none')
    expect(buildRefreshStep({ ...base, bundle: null })).toBe('none')
    expect(buildRefreshStep({ ...base, served: null })).toBe('none')
  })

  it('reloads, notifies, or defers a mismatch', () => {
    expect(buildRefreshStep(base)).toBe('reload')
    expect(buildRefreshStep({ ...base, attempted: 'b0' })).toBe('reload')
    expect(buildRefreshStep({ ...base, attempted: 'b2' })).toBe('notify')
    expect(buildRefreshStep({ ...base, attempted: undefined })).toBe('notify')
    expect(buildRefreshStep({ ...base, editing: true })).toBe('defer')
  })
})

describe('refreshIfStaleBuild', () => {
  it('reloads once per page for a mismatch', async () => {
    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return true
      },
      editing: () => false,
      reload: async () => {
        calls.push('reload')
      },
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b2'))
    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual(['record:b2', 'reload'])
  })

  it('ignores matching ids, missing headers, and 401s', async () => {
    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return true
      },
      editing: () => false,
      reload: async () => {
        calls.push('reload')
      },
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b1'))
    await refreshIfStaleBuild(served(null))
    await refreshIfStaleBuild(served('b2', 401))
    expect(calls).toEqual([])
  })

  it('defers while a field is focused, then retries', async () => {
    const calls: string[] = []
    let editing = true
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return true
      },
      editing: () => editing,
      reload: async () => {
        calls.push('reload')
      },
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual([])
    editing = false
    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual(['record:b2', 'reload'])
  })

  it('notifies when the attempt cannot be stored', async () => {
    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`)
        return false
      },
      editing: () => false,
      reload: async () => {
        calls.push('reload')
      },
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual(['record:b2', 'notify'])
  })

  it('notifies once after a prior reload attempt', async () => {
    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => 'b1',
      attempted: () => 'b2',
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b2'))
    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual(['notify'])
  })

  it('stays inert without a baked bundle id', async () => {
    const calls: string[] = []
    setBuildRefreshEffectsForTests({
      bundleId: () => null,
      notify: () => calls.push('notify'),
    })

    await refreshIfStaleBuild(served('b2'))
    expect(calls).toEqual([])
  })
})

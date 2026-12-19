import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FormEvent } from 'react'
import type { CatalogMilestone, Milestone } from '../../src/api'
import { useMomentComposer } from '../../src/hooks/useMomentComposer'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

const catalog: CatalogMilestone[] = [
  {
    key: 'first_smile',
    category: 'social',
    title_en: 'First smile',
    title_he: 'חיוך ראשון',
    typical_days_from: 30,
    typical_days_to: 60,
  },
  {
    key: 'first_roll',
    category: 'motor',
    title_en: 'First roll',
    title_he: 'גלגול ראשון',
    typical_days_from: 90,
    typical_days_to: 150,
  },
]

const achieved: Milestone = {
  id: 1,
  baby_id: 7,
  kind: 'developmental',
  catalog_key: 'first_smile',
  title: 'First smile',
  achieved_at: '2026-02-01',
  notes: null,
  album_layout: null,
  media: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useMomentComposer', () => {
  it('filters upcoming catalog items and saves a custom memory', async () => {
    const load = vi.fn(async () => {})
    stubFetch(() => jsonResponse({ ...achieved, id: 8, kind: 'memory', title: 'Park day' }))
    const { result } = renderHook(
      () =>
        useMomentComposer(7, 'en', load, async () => true, vi.fn(), [achieved], catalog, []),
      { wrapper: AppProviders },
    )
    expect(result.current.upcoming.map((row) => row.key)).toEqual(['first_roll'])
    expect(result.current.timelineMilestones).toHaveLength(1)

    act(() => result.current.startAddCustomMemory())
    act(() => {
      result.current.setMsTitle('Park day')
    })
    await act(async () => {
      await result.current.onSaveMilestone({ preventDefault() {} } as FormEvent)
    })
    expect(load).toHaveBeenCalled()
  })

  it('adds a catalog milestone and deletes after confirm', async () => {
    const load = vi.fn(async () => {})
    const confirm = vi.fn(async () => true)
    stubFetch((_url, init) => {
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      return jsonResponse(achieved)
    })
    const { result } = renderHook(
      () => useMomentComposer(7, 'en', load, confirm, vi.fn(), [achieved], catalog, []),
      { wrapper: AppProviders },
    )
    await act(async () => {
      await result.current.addCatalog(catalog[1])
    })
    expect(load).toHaveBeenCalled()
    act(() => result.current.startEditMilestone(achieved))
    expect(result.current.editingMilestoneId).toBe(1)
    await act(async () => {
      await result.current.removeMilestone(achieved)
    })
    expect(confirm).toHaveBeenCalled()
  })
})

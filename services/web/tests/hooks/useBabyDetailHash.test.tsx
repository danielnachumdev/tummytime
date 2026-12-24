import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Baby, Milestone } from '../../src/api'
import { useBabyDetailHash } from '../../src/hooks/useBabyDetailHash'

const baby: Baby = {
  id: 7,
  family_id: 1,
  name: 'Demo Baby',
  birth_date: '2025-12-01',
  sex: null,
  birth_weight_kg: null,
  birth_height_cm: null,
  birth_head_cm: null,
  notes: null,
  active: true,
  age_days: 100,
  avatar_url: null,
}

const memory: Milestone = {
  id: 12,
  baby_id: 7,
  kind: 'memory',
  catalog_key: null,
  title: 'Park day',
  achieved_at: '2026-03-01',
  notes: null,
  album_layout: null,
  media: [],
}

describe('useBabyDetailHash', () => {
  it('focuses a memory milestone and scrolls to it', () => {
    const target = document.createElement('div')
    target.id = 'milestone-12'
    target.scrollIntoView = vi.fn()
    document.body.appendChild(target)

    const setMomentKind = vi.fn()
    const setAddingMoment = vi.fn()
    const setEditingAvatar = vi.fn()
    const { result } = renderHook(() =>
      useBabyDetailHash(
        '#milestone-12',
        baby,
        [memory],
        [memory],
        false,
        setMomentKind,
        setAddingMoment,
        setEditingAvatar,
      ),
    )
    expect(result.current).toBe(12)
    expect(setMomentKind).toHaveBeenCalledWith('memory')
    expect(setAddingMoment).toHaveBeenCalledWith(false)
    expect(target.scrollIntoView).toHaveBeenCalled()
    target.remove()
  })

  it('opens memories and the avatar editor from hash shortcuts', () => {
    const memories = document.createElement('div')
    memories.id = 'milestones'
    memories.scrollIntoView = vi.fn()
    document.body.appendChild(memories)
    const setMomentKind = vi.fn()
    renderHook(() =>
      useBabyDetailHash('#memories', baby, [], [], false, setMomentKind, vi.fn(), vi.fn()),
    )
    expect(setMomentKind).toHaveBeenCalledWith('memory')

    const setEditingAvatar = vi.fn()
    const photo = document.createElement('div')
    photo.id = 'profile-photo'
    photo.scrollIntoView = vi.fn()
    document.body.appendChild(photo)
    renderHook(() =>
      useBabyDetailHash('#profile-photo', baby, [], [], false, vi.fn(), vi.fn(), setEditingAvatar),
    )
    expect(setEditingAvatar).toHaveBeenCalledWith(true)
    memories.remove()
    photo.remove()
  })
})

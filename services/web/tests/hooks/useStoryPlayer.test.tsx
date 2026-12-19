import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useStoryPlayer } from '../../src/hooks/useStoryPlayer'

describe('useStoryPlayer', () => {
  it('navigates an uncontrolled reel and holds playback', () => {
    const { result } = renderHook(() =>
      useStoryPlayer({ count: 3, disableAutoAdvance: true, durationMs: 1000 }),
    )
    expect(result.current.index).toBe(0)
    act(() => result.current.go(1))
    expect(result.current.index).toBe(1)
    act(() => result.current.goTo(9))
    expect(result.current.index).toBe(2)
    act(() => result.current.setHolding(true))
    expect(result.current.holding).toBe(true)
  })

  it('reports controlled index changes without owning the state', () => {
    const onIndexChange = vi.fn()
    const { result } = renderHook(() =>
      useStoryPlayer({
        count: 3,
        index: 1,
        onIndexChange,
        disableAutoAdvance: true,
      }),
    )
    expect(result.current.index).toBe(1)
    act(() => result.current.go(1))
    expect(onIndexChange).toHaveBeenCalledWith(2)
    expect(result.current.index).toBe(1)
  })
})

import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useRef } from 'react'
import { useSinglePage } from '../../src/hooks/useSinglePage'
import { SPREAD_MIN_WIDTH } from '../../src/components/album-book/albumFlip'

describe('useSinglePage', () => {
  it('uses the measured element width once the album is ready', () => {
    const el = document.createElement('div')
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: SPREAD_MIN_WIDTH - 20 })
    const { result, rerender } = renderHook(
      ({ ready }) => {
        const ref = useRef<HTMLElement | null>(el)
        return useSinglePage(ref, ready)
      },
      { initialProps: { ready: false } },
    )
    rerender({ ready: true })
    expect(result.current).toBe(true)
  })
})

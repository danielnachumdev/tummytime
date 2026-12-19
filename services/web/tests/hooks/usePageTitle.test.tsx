import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { usePageTitle } from '../../src/hooks/usePageTitle'

describe('usePageTitle', () => {
  it('sets a titled document name and falls back to the product name', () => {
    const { rerender } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: 'Demo album' },
    })
    expect(document.title).toBe('Demo album · Tummytime')
    rerender({ title: '' })
    expect(document.title).toBe('Tummytime')
  })
})

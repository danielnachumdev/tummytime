import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '../helpers/render'

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('useQuickLogShortcut', () => {
  it('logs a valid shortcut once the baby is ready', async () => {
    window.history.replaceState({}, '', '/?quick=feed_bottle')
    const { useQuickLogShortcut } = await import('../../src/hooks/useQuickLogShortcut')
    const log = vi.fn()
    renderHook(() => useQuickLogShortcut(7, true, log), {
      wrapper: ({ children }) => <AppProviders route="/?quick=feed_bottle">{children}</AppProviders>,
    })
    await waitFor(() => expect(log).toHaveBeenCalledWith('feed_bottle'))
  })

  it('ignores unknown shortcut values', async () => {
    window.history.replaceState({}, '', '/?quick=bath')
    const { useQuickLogShortcut } = await import('../../src/hooks/useQuickLogShortcut')
    const log = vi.fn()
    renderHook(() => useQuickLogShortcut(7, true, log), {
      wrapper: ({ children }) => <AppProviders route="/?quick=bath">{children}</AppProviders>,
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(log).not.toHaveBeenCalled()
  })
})

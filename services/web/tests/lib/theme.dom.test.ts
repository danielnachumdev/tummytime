import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  readThemePreference,
  resolveTheme,
  watchThemePreference,
} from '../../src/lib/theme'

afterEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.head.querySelector('meta[name="theme-color"]')?.remove()
  vi.useRealTimers()
})

describe('theme storage and application', () => {
  it('defaults to device and migrates legacy stored values', () => {
    expect(readThemePreference()).toBe('device')
    localStorage.setItem('tummytime.theme', 'system')
    expect(readThemePreference()).toBe('device')
    expect(localStorage.getItem('tummytime.theme')).toBe('device')
  })

  it('applies a scheme, theme-color, and stored preference', () => {
    const meta = document.createElement('meta')
    meta.setAttribute('name', 'theme-color')
    document.head.appendChild(meta)

    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(meta.getAttribute('content')).toBe('#0f1a16')
    expect(localStorage.getItem('tummytime.theme')).toBe('dark')

    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(meta.getAttribute('content')).toBe('#eaf1ec')
  })

  it('resolves device theme from matchMedia when no override is passed', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false
      },
    } as unknown as MediaQueryList)
    expect(resolveTheme('device')).toBe('dark')
  })
})

describe('watchThemePreference', () => {
  it('reapplies device and smart themes on media and visibility changes', () => {
    const listeners = new Map<string, () => void>()
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addEventListener(_type: string, listener: EventListenerOrEventListenerObject) {
        listeners.set('media', () => {
          if (typeof listener === 'function') listener(new Event('change') as MediaQueryListEvent)
        })
      },
      removeEventListener() {
        listeners.delete('media')
      },
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false
      },
    } as unknown as MediaQueryList)

    applyTheme('device')
    const stop = watchThemePreference()
    listeners.get('media')?.()
    expect(document.documentElement.dataset.theme).toBe('light')

    applyTheme('smart')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(localStorage.getItem('tummytime.theme')).toBe('smart')
    stop()
  })
})

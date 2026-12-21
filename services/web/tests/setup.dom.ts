import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { setBuildRefreshEffectsForTests } from '../src/lib/buildRefresh'
import { installFetchBackedXhr } from './helpers/fetchBackedXhr'

localStorage.setItem('tummytime.locale', 'en')

const { default: i18n } = await import('../src/i18n')
await i18n.changeLanguage('en')

const NativeURL = globalThis.URL
const nativeMatchMedia = window.matchMedia?.bind(window)

function testMatchMedia(query: string): MediaQueryList {
  if (query.includes('prefers-reduced-motion')) {
    return {
      matches: true,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false
      },
    } as MediaQueryList
  }
  if (nativeMatchMedia) return nativeMatchMedia(query)
  return {
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() {
      return false
    },
  } as MediaQueryList
}

function installDomDefaults() {
  globalThis.URL = NativeURL
  window.URL = NativeURL
  window.matchMedia = testMatchMedia
  URL.createObjectURL = () => 'blob:test'
  URL.revokeObjectURL = () => {}
  window.scrollTo = () => {}
  HTMLMediaElement.prototype.play = () => Promise.resolve()
  HTMLMediaElement.prototype.pause = () => {}
  HTMLMediaElement.prototype.load = () => {}
  localStorage.clear()
  localStorage.setItem('tummytime.locale', 'en')
  installFetchBackedXhr()
}

installDomDefaults()

if (typeof ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as typeof ResizeObserver
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  installDomDefaults()
  setBuildRefreshEffectsForTests({})
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
  document.documentElement.removeAttribute('data-theme')
  sessionStorage.clear()
  await i18n.changeLanguage('en')
})

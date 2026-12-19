import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

localStorage.setItem('tummytime.locale', 'en')

const { default: i18n } = await import('../src/i18n')
await i18n.changeLanguage('en')

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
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
    }) as MediaQueryList
}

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

window.scrollTo = () => {}

URL.createObjectURL = () => 'blob:test'
URL.revokeObjectURL = () => {}

if (!HTMLMediaElement.prototype.play) {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
} else {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
}
HTMLMediaElement.prototype.pause = () => {}
HTMLMediaElement.prototype.load = () => {}

afterEach(() => {
  cleanup()
})

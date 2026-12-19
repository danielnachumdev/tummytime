import { afterEach, describe, expect, it } from 'vitest'
import en from '../../src/locales/en/common.json'
import he from '../../src/locales/he/common.json'
import { uiString } from '../../src/lib/uiString'

const originalDocument = globalThis.document
const originalStorage = globalThis.localStorage

afterEach(() => {
  Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage })
})

describe('uiString', () => {
  it('falls back to Hebrew when no document or storage language is set', () => {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: undefined })
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined })
    expect(uiString('staleBuildNotice')).toBe(he.staleBuildNotice)
  })

  it('reads the document language first', () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { documentElement: { lang: 'en' } },
    })
    expect(uiString('staleBuildNotice')).toBe(en.staleBuildNotice)
  })

  it('reads a saved locale when the document language is missing', () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { documentElement: { lang: '' } },
    })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => (key === 'tummytime.locale' ? 'en' : null),
      },
    })
    expect(uiString('uploadFailed')).toBe(en.uploadFailed)
  })

  it('ignores storage errors and unknown saved values', () => {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: undefined })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error('blocked')
        },
      },
    })
    expect(uiString('canvasUnavailable')).toBe(he.canvasUnavailable)
  })
})

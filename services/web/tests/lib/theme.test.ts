import { describe, expect, it } from 'vitest'
import {
  SMART_DARK_END_HOUR,
  SMART_DARK_START_HOUR,
  coerceThemePreference,
  msUntilNextSmartTransition,
  normalizeThemePreference,
  resolveTheme,
  smartSchemeForHour,
} from '../../src/lib/theme'

describe('theme preference', () => {
  it('uses 19:00–07:00 as the smart dark window', () => {
    expect(SMART_DARK_START_HOUR).toBe(19)
    expect(SMART_DARK_END_HOUR).toBe(7)
  })

  it('coerces stored preference values', () => {
    expect(coerceThemePreference('light')).toBe('light')
    expect(coerceThemePreference('dark')).toBe('dark')
    expect(coerceThemePreference('device')).toBe('device')
    expect(coerceThemePreference('smart')).toBe('smart')
    expect(coerceThemePreference('system')).toBe('device')
    expect(coerceThemePreference('automatic')).toBe('device')
    expect(coerceThemePreference('nope')).toBeNull()
    expect(coerceThemePreference(null)).toBeNull()
  })

  it('normalizes missing or legacy values to device', () => {
    expect(normalizeThemePreference('system')).toBe('device')
    expect(normalizeThemePreference('automatic')).toBe('device')
    expect(normalizeThemePreference(undefined)).toBe('device')
    expect(normalizeThemePreference('smart')).toBe('smart')
  })
})

describe('smart scheme', () => {
  it('maps hours onto light and dark', () => {
    expect(smartSchemeForHour(0)).toBe('dark')
    expect(smartSchemeForHour(6)).toBe('dark')
    expect(smartSchemeForHour(6.9)).toBe('dark')
    expect(smartSchemeForHour(7)).toBe('light')
    expect(smartSchemeForHour(12)).toBe('light')
    expect(smartSchemeForHour(18)).toBe('light')
    expect(smartSchemeForHour(19)).toBe('dark')
    expect(smartSchemeForHour(23)).toBe('dark')
    expect(smartSchemeForHour(24)).toBe('dark')
    expect(smartSchemeForHour(-1)).toBe('dark')
  })

  it('resolves explicit and derived themes', () => {
    expect(resolveTheme('light')).toBe('light')
    expect(resolveTheme('dark')).toBe('dark')
    expect(resolveTheme('device', { prefersDark: true })).toBe('dark')
    expect(resolveTheme('device', { prefersDark: false })).toBe('light')
    expect(resolveTheme('smart', { hour: 8 })).toBe('light')
    expect(resolveTheme('smart', { hour: 20 })).toBe('dark')
    expect(resolveTheme('smart')).toMatch(/light|dark/)
  })

  it('schedules the next smart transition', () => {
    const evening = new Date(2026, 2, 15, 18, 30, 0)
    const toEvening = msUntilNextSmartTransition(evening)
    expect(toEvening).toBeGreaterThan(0)
    expect(toEvening).toBeLessThanOrEqual(30 * 60 * 1000)
    const at19 = new Date(evening.getTime() + toEvening)
    expect(at19.getHours()).toBe(19)
    expect(at19.getMinutes()).toBe(0)

    const night = new Date(2026, 2, 15, 20, 0, 0)
    const at7 = new Date(night.getTime() + msUntilNextSmartTransition(night))
    expect(at7.getDate()).toBe(16)
    expect(at7.getHours()).toBe(7)

    const predawn = new Date(2026, 2, 15, 5, 0, 0)
    const dawn = new Date(predawn.getTime() + msUntilNextSmartTransition(predawn))
    expect(dawn.getDate()).toBe(15)
    expect(dawn.getHours()).toBe(7)
  })
})

/**
 * Unit checks for theme preference migration + Smart hour mapping.
 * Run: npx --yes tsx scripts/test-theme.mjs
 */
import assert from 'node:assert/strict'
import {
  SMART_DARK_END_HOUR,
  SMART_DARK_START_HOUR,
  coerceThemePreference,
  msUntilNextSmartTransition,
  normalizeThemePreference,
  resolveTheme,
  smartSchemeForHour,
} from '../src/lib/theme.ts'

assert.equal(SMART_DARK_START_HOUR, 19)
assert.equal(SMART_DARK_END_HOUR, 7)

assert.equal(coerceThemePreference('light'), 'light')
assert.equal(coerceThemePreference('dark'), 'dark')
assert.equal(coerceThemePreference('device'), 'device')
assert.equal(coerceThemePreference('smart'), 'smart')
assert.equal(coerceThemePreference('system'), 'device')
assert.equal(coerceThemePreference('automatic'), 'device')
assert.equal(coerceThemePreference('nope'), null)
assert.equal(coerceThemePreference(null), null)

assert.equal(normalizeThemePreference('system'), 'device')
assert.equal(normalizeThemePreference('automatic'), 'device')
assert.equal(normalizeThemePreference(undefined), 'device')
assert.equal(normalizeThemePreference('smart'), 'smart')

assert.equal(smartSchemeForHour(0), 'dark')
assert.equal(smartSchemeForHour(6), 'dark')
assert.equal(smartSchemeForHour(6.9), 'dark')
assert.equal(smartSchemeForHour(7), 'light')
assert.equal(smartSchemeForHour(12), 'light')
assert.equal(smartSchemeForHour(18), 'light')
assert.equal(smartSchemeForHour(19), 'dark')
assert.equal(smartSchemeForHour(23), 'dark')

assert.equal(resolveTheme('light'), 'light')
assert.equal(resolveTheme('dark'), 'dark')
assert.equal(resolveTheme('device', { prefersDark: true }), 'dark')
assert.equal(resolveTheme('device', { prefersDark: false }), 'light')
assert.equal(resolveTheme('smart', { hour: 8 }), 'light')
assert.equal(resolveTheme('smart', { hour: 20 }), 'dark')

const evening = new Date(2026, 2, 15, 18, 30, 0)
const toEvening = msUntilNextSmartTransition(evening)
assert.ok(toEvening > 0)
assert.ok(toEvening <= 30 * 60 * 1000)
const at19 = new Date(evening.getTime() + toEvening)
assert.equal(at19.getHours(), 19)
assert.equal(at19.getMinutes(), 0)

const night = new Date(2026, 2, 15, 20, 0, 0)
const toMorning = msUntilNextSmartTransition(night)
const at7 = new Date(night.getTime() + toMorning)
assert.equal(at7.getDate(), 16)
assert.equal(at7.getHours(), 7)

const predawn = new Date(2026, 2, 15, 5, 0, 0)
const toDawn = msUntilNextSmartTransition(predawn)
const dawn = new Date(predawn.getTime() + toDawn)
assert.equal(dawn.getDate(), 15)
assert.equal(dawn.getHours(), 7)

console.log('theme ok')

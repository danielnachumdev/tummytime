export type ThemePreference = 'light' | 'dark' | 'device' | 'smart'
export type ColorScheme = 'light' | 'dark'

const STORAGE_KEY = 'tummytime.theme'

const THEME_COLORS = { light: '#eaf1ec', dark: '#0f1a16' } as const

/** Local hour when Smart switches to dark (inclusive). */
export const SMART_DARK_START_HOUR = 19
/** Local hour when Smart switches back to light (exclusive end of dark window). */
export const SMART_DARK_END_HOUR = 7

const LEGACY_DEVICE = new Set(['system', 'automatic'])

let smartTimer: ReturnType<typeof setTimeout> | null = null

/** Map stored / server values onto current preferences (migrates legacy Auto names). */
export function coerceThemePreference(raw: unknown): ThemePreference | null {
  if (typeof raw !== 'string') return null
  if (raw === 'light' || raw === 'dark' || raw === 'device' || raw === 'smart') return raw
  if (LEGACY_DEVICE.has(raw)) return 'device'
  return null
}

export function normalizeThemePreference(raw: unknown): ThemePreference {
  return coerceThemePreference(raw) ?? 'device'
}

/** Smart: dark from 19:00 up to (but not including) 07:00 local. */
export function smartSchemeForHour(hour: number): ColorScheme {
  const h = ((Math.floor(hour) % 24) + 24) % 24
  return h >= SMART_DARK_START_HOUR || h < SMART_DARK_END_HOUR ? 'dark' : 'light'
}

/** Milliseconds until the next Smart light/dark boundary in local time. */
export function msUntilNextSmartTransition(now: Date = new Date()): number {
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const hour = now.getHours()
  let next: Date
  if (hour >= SMART_DARK_START_HOUR) {
    next = new Date(y, m, d + 1, SMART_DARK_END_HOUR, 0, 0, 0)
  } else if (hour < SMART_DARK_END_HOUR) {
    next = new Date(y, m, d, SMART_DARK_END_HOUR, 0, 0, 0)
  } else {
    next = new Date(y, m, d, SMART_DARK_START_HOUR, 0, 0, 0)
  }
  return Math.max(0, next.getTime() - now.getTime())
}

export function resolveTheme(
  pref: ThemePreference,
  opts?: { prefersDark?: boolean; hour?: number },
): ColorScheme {
  if (pref === 'light' || pref === 'dark') return pref
  if (pref === 'smart') {
    const hour = opts?.hour ?? new Date().getHours()
    return smartSchemeForHour(hour)
  }
  const prefersDark =
    opts?.prefersDark ?? window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  return prefersDark ? 'dark' : 'light'
}

function clearSmartTimer() {
  if (smartTimer != null) {
    clearTimeout(smartTimer)
    smartTimer = null
  }
}

function scheduleSmartTimer() {
  clearSmartTimer()
  if (readThemePreference() !== 'smart') return
  const delay = Math.max(1000, msUntilNextSmartTransition())
  smartTimer = setTimeout(() => {
    smartTimer = null
    if (readThemePreference() === 'smart') applyTheme('smart')
  }, delay)
}

export function readThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    const pref = normalizeThemePreference(saved)
    if (saved !== pref) {
      try {
        localStorage.setItem(STORAGE_KEY, pref)
      } catch {
        /* ignore */
      }
    }
    return pref
  } catch {
    return 'device'
  }
}

export function applyTheme(pref: ThemePreference) {
  const normalized = normalizeThemePreference(pref)
  const scheme = resolveTheme(normalized)
  document.documentElement.dataset.theme = scheme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[scheme])
  try {
    localStorage.setItem(STORAGE_KEY, normalized)
  } catch {
    /* ignore */
  }
  if (normalized === 'smart') scheduleSmartTimer()
  else clearSmartTimer()
}

/** Re-apply when OS appearance or Smart day-boundary / tab focus changes. */
export function watchThemePreference(): () => void {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const onMedia = () => {
    if (readThemePreference() === 'device') applyTheme('device')
  }
  const onVisibility = () => {
    if (document.visibilityState !== 'visible') return
    const pref = readThemePreference()
    if (pref === 'device' || pref === 'smart') applyTheme(pref)
  }
  media?.addEventListener('change', onMedia)
  document.addEventListener('visibilitychange', onVisibility)
  if (readThemePreference() === 'smart') scheduleSmartTimer()
  return () => {
    media?.removeEventListener('change', onMedia)
    document.removeEventListener('visibilitychange', onVisibility)
    clearSmartTimer()
  }
}

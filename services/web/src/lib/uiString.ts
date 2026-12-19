import en from '../locales/en/common.json'
import he from '../locales/he/common.json'

type UiKey = keyof typeof en

/** Resolve a UI string without booting react-i18next (safe for node unit tests). */
export function uiString(key: UiKey): string {
  const table = currentUiLang() === 'en' ? en : he
  return table[key] ?? en[key]
}

function currentUiLang(): 'en' | 'he' {
  const fromDoc = globalThis.document?.documentElement?.lang
  if (fromDoc === 'en' || fromDoc === 'he') return fromDoc
  try {
    const saved = globalThis.localStorage?.getItem('tummytime.locale')
    if (saved === 'en' || saved === 'he') return saved
  } catch {
    /* ignore */
  }
  return 'he'
}

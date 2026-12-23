import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth'
import { applyTheme, coerceThemePreference } from '../lib/theme'

/** Applies server-side preferences once per signed-in user. */
export function useSyncedPreferences() {
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const userId = user?.id
  useEffect(() => {
    if (!user) return
    const { theme, locale } = user.preferences ?? {}
    const pref = coerceThemePreference(theme)
    if (pref) applyTheme(pref)
    if ((locale === 'en' || locale === 'he') && locale !== i18n.language) {
      void i18n.changeLanguage(locale)
    }
    // Only on sign-in; later changes come from Settings, which updates both sides.
  }, [userId])
}

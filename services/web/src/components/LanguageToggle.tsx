import { useTranslation } from 'react-i18next'
import { Button } from './Button'

/** Compact switch between the two supported languages (no server sync). */
export function LanguageToggle() {
  const { i18n } = useTranslation()
  const next = i18n.language === 'he' ? 'en' : 'he'
  return (
    <Button variant="ghost" size="sm" icon="globe" lang={next} onClick={() => void i18n.changeLanguage(next)}>
      {next === 'he' ? 'עברית' : 'English'}
    </Button>
  )
}

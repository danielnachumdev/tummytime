import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'
import './Button.css'

/** Compact switch between the two supported languages (no server sync). */
export function LanguageToggle() {
  const { i18n } = useTranslation()
  const next = i18n.language === 'he' ? 'en' : 'he'
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      lang={next}
      onClick={() => void i18n.changeLanguage(next)}
    >
      <Icon name="globe" size={16} />
      <span className="btn-label">{next === 'he' ? 'עברית' : 'English'}</span>
    </button>
  )
}

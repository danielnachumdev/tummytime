import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import './LegalLinks.css'

export function LegalLinks({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <span className={className ? `legal-links ${className}` : 'legal-links'}>
      <Link to="/privacy">{t('privacyLink')}</Link>
      <span aria-hidden="true">·</span>
      <Link to="/terms">{t('termsLink')}</Link>
    </span>
  )
}

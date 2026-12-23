import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { Brand } from '../components/Brand'
import { LanguageToggle } from '../components/LanguageToggle'
import { useAppVersion } from '../components/AppVersion'
import { usePageTitle } from '../hooks/usePageTitle'
import { formatDate } from '../lib/format'
import './PrivacyPage.css'
import './TermsPage.css'

// Change together with TERMS_VERSION in the API when the text changes materially.
const TERMS_UPDATED = new Date(2026, 11, 23)

const SECTIONS = [
  { id: 'operator', title: 'termsOperatorTitle', body: 'termsOperatorBody' },
  { id: 'eligibility', title: 'termsEligibilityTitle', body: 'termsEligibilityBody' },
  { id: 'account', title: 'termsAccountTitle', body: 'termsAccountBody' },
  { id: 'family', title: 'termsFamilyTitle', body: 'termsFamilyBody' },
  { id: 'content', title: 'termsContentTitle', body: 'termsContentBody' },
  { id: 'use', title: 'termsUseTitle', body: 'termsUseBody' },
  { id: 'beta', title: 'termsBetaTitle', body: 'termsBetaBody' },
  { id: 'medical', title: 'termsMedicalTitle', body: 'termsMedicalBody' },
  { id: 'liability', title: 'termsLiabilityTitle', body: 'termsLiabilityBody' },
  { id: 'ending', title: 'termsEndingTitle', body: 'termsEndingBody' },
  { id: 'changes', title: 'termsChangesTitle', body: 'termsChangesBody' },
  { id: 'privacy', title: 'termsPrivacyTitle', body: 'termsPrivacyBody' },
  { id: 'contact', title: 'termsContactTitle', body: 'termsContactBody' },
] as const

export function TermsPage() {
  const { t, i18n } = useTranslation()
  const { hash } = useLocation()
  const termsVersion = useAppVersion()?.terms_version
  usePageTitle(t('termsTitle'))

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])

  return (
    <div className="privacy">
      <header className="privacy-top">
        <Brand />
        <LanguageToggle />
      </header>
      <main className="privacy-main terms-main">
        <p className="privacy-kicker">{t('termsKicker')}</p>
        <h1>{t('termsTitle')}</h1>
        <p className="terms-meta">
          {t('termsUpdated', { date: formatDate(TERMS_UPDATED, i18n.language) })}
          {termsVersion && <> · {t('termsVersion', { version: termsVersion })}</>}
        </p>
        <p className="privacy-lede">{t('termsLede')}</p>
        {SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="privacy-section">
            <h2>{t(section.title)}</h2>
            <p>
              <Trans i18nKey={section.body} components={{ privacy: <Link to="/privacy" /> }} />
            </p>
          </section>
        ))}
        <p className="privacy-back">
          <Link to="/">{t('privacyBack')}</Link>
        </p>
      </main>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Brand } from '../components/Brand'
import { LanguageToggle } from '../components/LanguageToggle'
import { usePageTitle } from '../hooks/usePageTitle'
import './PrivacyPage.css'

const SECTIONS = [
  { title: 'privacyKeepTitle', body: 'privacyKeepBody' },
  { title: 'privacySeeTitle', body: 'privacySeeBody' },
  { title: 'privacyShareTitle', body: 'privacyShareBody' },
  { title: 'privacyChoiceTitle', body: 'privacyChoiceBody' },
] as const

export function PrivacyPage() {
  const { t } = useTranslation()
  usePageTitle(t('privacyTitle'))

  return (
    <div className="privacy">
      <header className="privacy-top">
        <Brand />
        <LanguageToggle />
      </header>
      <main className="privacy-main">
        <p className="privacy-kicker">{t('privacyKicker')}</p>
        <h1>{t('privacyTitle')}</h1>
        <p className="privacy-lede">{t('privacyLede')}</p>
        {SECTIONS.map((section) => (
          <section key={section.title} className="privacy-section">
            <h2>{t(section.title)}</h2>
            <p>{t(section.body)}</p>
          </section>
        ))}
        <p className="privacy-back">
          <Link to="/">{t('privacyBack')}</Link>
        </p>
      </main>
    </div>
  )
}

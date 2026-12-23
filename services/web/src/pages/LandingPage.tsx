import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { Brand } from '../components/Brand'
import { ButtonLink } from '../components/Button'
import { Icon, type IconName } from '../components/Icon'
import { LanguageToggle } from '../components/LanguageToggle'
import { LegalLinks } from '../components/LegalLinks'
import { usePageTitle } from '../hooks/usePageTitle'
import './LandingPage.css'

const WHY = [
  { title: 'landingWhyChatTitle', body: 'landingWhyChatBody', icon: 'clock' },
  { title: 'landingWhyMomentsTitle', body: 'landingWhyMomentsBody', icon: 'book' },
  { title: 'landingWhyTogetherTitle', body: 'landingWhyTogetherBody', icon: 'heart' },
] as const satisfies ReadonlyArray<{ title: string; body: string; icon: IconName }>

const FEATURES = [
  { title: 'landingFeatureLogTitle', body: 'landingFeatureLogBody', icon: 'baby' },
  { title: 'landingFeatureAlbumTitle', body: 'landingFeatureAlbumBody', icon: 'image' },
  { title: 'landingFeatureGrowthTitle', body: 'landingFeatureGrowthBody', icon: 'sprout' },
  { title: 'landingFeatureNudgeTitle', body: 'landingFeatureNudgeBody', icon: 'bell' },
] as const satisfies ReadonlyArray<{ title: string; body: string; icon: IconName }>

export function LandingPage() {
  const { t, i18n } = useTranslation()
  const shotLang = i18n.language?.startsWith('he') ? 'he' : 'en'
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null)
  usePageTitle(t('landingTitle'))

  useEffect(() => {
    let cancelled = false
    void api
      .registrationOpen()
      .then((body) => {
        if (!cancelled) setRegistrationOpen(body.open)
      })
      .catch(() => {
        if (!cancelled) setRegistrationOpen(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const signupOpen = registrationOpen === true
  const startTo = signupOpen ? '/register' : '/request'
  const startLabel = signupOpen ? t('landingCtaStart') : t('landingCtaRequest')
  const closeBody = signupOpen ? t('landingCloseBody') : t('landingCloseInviteBody')

  return (
    <div className="landing">
      <header className="landing-top">
        <Brand />
        <div className="landing-top-actions">
          <LanguageToggle />
          <ButtonLink to="/login" variant="ghost" size="sm">
            {t('login')}
          </ButtonLink>
          <ButtonLink to={startTo} variant="primary" size="sm">
            {startLabel}
          </ButtonLink>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-kicker">{t('landingKicker')}</p>
            <h1>{t('landingHeadline')}</h1>
            <p className="landing-lede">{t('landingLede')}</p>
            <div className="landing-hero-actions">
              <ButtonLink to={startTo} variant="primary" size="lg">
                {startLabel}
              </ButtonLink>
              <ButtonLink to="/login" variant="secondary" size="lg">
                {t('landingCtaLogin')}
              </ButtonLink>
            </div>
            {registrationOpen === false && (
              <p className="landing-invite-hint">{t('landingInviteHint')}</p>
            )}
          </div>
          <figure className="landing-showcase">
            <img
              className="landing-phone"
              src={`/landing/phone-log.${shotLang}.webp`}
              alt={t('landingPhoneAlt')}
              width={390}
              height={844}
            />
            <img
              className="landing-desktop"
              src={`/landing/desktop-album.${shotLang}.webp`}
              alt={t('landingAlbumAlt')}
              width={1440}
              height={900}
            />
            <figcaption>{t('landingDevicesCaption')}</figcaption>
          </figure>
        </section>

        <section className="landing-section">
          <h2>{t('landingWhyTitle')}</h2>
          <div className="landing-cards">
            {WHY.map((item) => (
              <article key={item.title} className="landing-card">
                <span className="landing-card-icon">
                  <Icon name={item.icon} />
                </span>
                <h3>{t(item.title)}</h3>
                <p>{t(item.body)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section">
          <h2>{t('landingFeaturesTitle')}</h2>
          <div className="landing-features">
            {FEATURES.map((item) => (
              <article key={item.title} className="landing-feature">
                <span className="landing-card-icon">
                  <Icon name={item.icon} />
                </span>
                <div>
                  <h3>{t(item.title)}</h3>
                  <p>{t(item.body)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-close">
          <h2>{t('landingCloseTitle')}</h2>
          <p>{closeBody}</p>
          <ButtonLink to={startTo} variant="primary" size="lg">
            {startLabel}
          </ButtonLink>
        </section>
      </main>
      <footer className="landing-foot">
        <LegalLinks />
      </footer>
    </div>
  )
}

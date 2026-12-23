import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { Brand } from '../components/Brand'
import { Button } from '../components/Button'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'
import { LanguageToggle } from '../components/LanguageToggle'
import { NotificationsPrompt } from '../components/NotificationsPrompt'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSyncedPreferences } from '../hooks/useSyncedPreferences'
import { pushAvailability } from '../lib/webPush'
import { OnboardingBabyList } from './onboarding/OnboardingBabyList'
import './OnboardingPage.css'

export function CoParentWelcomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, setUser } = useAuth()
  const { babies, loading } = useBabies()
  const [push] = useState(pushAvailability)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const family = user?.family_name
  const title = family ? t('welcomeFamilyTitle', { family }) : t('onboardingWelcome')
  usePageTitle(title)
  useSyncedPreferences()

  useEffect(() => {
    if (!loading) headingRef.current?.focus()
  }, [loading])

  async function start() {
    setBusy(true)
    setError('')
    try {
      setUser(await api.patchPreferences({ welcome_seen: true }))
      navigate('/', { replace: true })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
      setBusy(false)
    }
  }

  return (
    <div className="onboarding-page">
      <div className="onboarding-topline">
        <Brand static />
        <LanguageToggle />
      </div>
      <main className="onboarding-card">
        {loading ? (
          <LoadingState />
        ) : (
          <>
            <h1 ref={headingRef} tabIndex={-1} className="onboarding-title">
              {title}
            </h1>
            <p className="onboarding-lead">{t('welcomeLead')}</p>
            {babies.length > 0 && (
              <section className="onboarding-section">
                <h2>{t('onboardingBabyAdded')}</h2>
                <OnboardingBabyList babies={babies} />
              </section>
            )}
            {push !== 'unsupported' && (
              <section className="onboarding-section">
                <h2>{t('onboardingRemindersTitle')}</h2>
                <p>{t('onboardingRemindersLead')}</p>
                <NotificationsPrompt availability={push} />
              </section>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <div className="onboarding-footer">
              <Button
                variant="primary"
                className="onboarding-next"
                iconEnd="arrowRight"
                busy={busy}
                disabled={busy}
                onClick={() => void start()}
              >
                {t('welcomeGetStarted')}
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

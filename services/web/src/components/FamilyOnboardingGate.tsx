import { useCallback, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { OnboardingPage } from '../pages/OnboardingPage'
import '../pages/OnboardingPage.css'
import { AppLayout } from './AppLayout'
import { Button } from './Button'
import { errorMessage, LoadingState, Notice } from './Feedback'

/** Holds a new family on first-run setup until quick actions are saved. */
export function FamilyOnboardingGate() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [status, setStatus] = useState<'loading' | 'needed' | 'complete' | 'error'>('loading')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setStatus('loading')
    setError('')
    void api
      .familyPreferences()
      .then((prefs) => {
        setStatus(prefs.onboarding_complete === false ? 'needed' : 'complete')
      })
      .catch((err) => {
        setError(errorMessage(err, t('genericError')))
        setStatus('error')
      })
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  if (status === 'loading') return <LoadingState fullscreen />
  if (status === 'error') {
    return (
      <div className="onboarding-page">
        <Notice tone="error">{error}</Notice>
        <Button variant="primary" onClick={load}>
          {t('onboardingRetry')}
        </Button>
      </div>
    )
  }
  if (status === 'needed') {
    if (pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
    return <OnboardingPage onComplete={() => setStatus('complete')} />
  }
  if (pathname === '/onboarding') return <Navigate to="/" replace />
  return <AppLayout />
}

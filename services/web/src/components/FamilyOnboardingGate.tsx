import { useCallback, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../auth'
import { CoParentWelcomePage } from '../pages/CoParentWelcomePage'
import { OnboardingPage } from '../pages/OnboardingPage'
import '../pages/OnboardingPage.css'
import { AppLayout } from './AppLayout'
import { Button } from './Button'
import { errorMessage, LoadingState, Notice } from './Feedback'
import { ToastProvider } from './Toast'

/** Holds a new family on first-run setup, then greets co-parents who join later once. */
export function FamilyOnboardingGate() {
  const { t } = useTranslation()
  const { user, setUser } = useAuth()
  const { pathname } = useLocation()
  const [status, setStatus] = useState<'loading' | 'needed' | 'complete' | 'error'>('loading')
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(() => {
    setStatus('loading')
    setError(null)
    void api
      .familyPreferences()
      .then((prefs) => {
        setStatus(prefs.onboarding_complete === false ? 'needed' : 'complete')
      })
      .catch((err: unknown) => {
        setError(err)
        setStatus('error')
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (status === 'loading') return <LoadingState fullscreen />
  if (status === 'error') {
    return (
      <div className="onboarding-page">
        <Notice tone="error">{errorMessage(error, t('genericError'))}</Notice>
        <Button variant="primary" onClick={load}>
          {t('onboardingRetry')}
        </Button>
      </div>
    )
  }
  if (status === 'needed') {
    if (pathname !== '/onboarding') return <Navigate to="/onboarding" replace />
    return (
      <ToastProvider>
        <OnboardingPage
          onComplete={() => {
            if (user) setUser({ ...user, preferences: { ...user.preferences, welcome_seen: true } })
            setStatus('complete')
          }}
        />
      </ToastProvider>
    )
  }
  if (pathname === '/onboarding') return <Navigate to="/" replace />
  if (user?.preferences?.welcome_seen === false) {
    return (
      <ToastProvider>
        <CoParentWelcomePage />
      </ToastProvider>
    )
  }
  return <AppLayout />
}

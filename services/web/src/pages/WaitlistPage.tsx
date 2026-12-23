import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api'
import { AuthShell } from '../components/AuthShell'
import { LoadingState, Notice } from '../components/Feedback'

type WaitlistState = 'loading' | 'joined' | 'invalid' | 'expired' | 'error'

function failureState(err: unknown): WaitlistState {
  if (err instanceof ApiError && err.status === 404) return 'invalid'
  if (err instanceof ApiError && err.status === 410) return 'expired'
  return 'error'
}

/** One-click waitlist link from a beta rejection email (signed out, no login). */
export function WaitlistPage() {
  const { token = '' } = useParams()
  const { t } = useTranslation()
  const [state, setState] = useState<WaitlistState>(token ? 'loading' : 'invalid')

  useEffect(() => {
    if (!token) return
    let cancelled = false
    void api
      .joinWaitlist(token)
      .then(() => {
        if (!cancelled) setState('joined')
      })
      .catch((err: unknown) => {
        if (!cancelled) setState(failureState(err))
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <AuthShell
      title={t('waitlistTitle')}
      footer={
        <>
          <Link to="/">{t('waitlistHome')}</Link>
          <span className="auth-privacy">
            <Link to="/privacy">{t('privacyLink')}</Link>
          </span>
        </>
      }
    >
      {state === 'loading' && <LoadingState />}
      {state === 'joined' && (
        <Notice tone="success" title={t('waitlistJoinedTitle')}>
          <p>{t('waitlistJoinedBody')}</p>
        </Notice>
      )}
      {state === 'invalid' && (
        <Notice tone="info" title={t('waitlistInvalidTitle')}>
          <p>{t('waitlistInvalidBody')}</p>
        </Notice>
      )}
      {state === 'expired' && (
        <Notice tone="info" title={t('waitlistExpiredTitle')}>
          <p>{t('waitlistExpiredBody')}</p>
        </Notice>
      )}
      {state === 'error' && <Notice tone="error">{t('genericError')}</Notice>}
    </AuthShell>
  )
}

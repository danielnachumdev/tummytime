import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, PASSWORD_LOGIN_STRATEGY } from '../api'
import { useAuth } from '../auth'
import { afterAuthPath } from '../lib/registration'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { AllRequiredFields, TextField } from '../components/Field'
import { apiErrorMessage, LoadingState, Notice } from '../components/Feedback'
import { LegalLinks } from '../components/LegalLinks'
import { TermsConsent } from '../components/TermsConsent'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null)
  const [passwordLogin, setPasswordLogin] = useState(true)
  const isLogin = mode === 'login'

  useEffect(() => {
    let cancelled = false
    void api
      .registrationOpen()
      .then((body) => {
        if (!cancelled) setRegistrationOpen(body.open)
      })
      .catch(() => {
        // Fail closed for standalone register; login still works.
        if (!cancelled) setRegistrationOpen(false)
      })
    void api
      .loginStrategies()
      .then((body) => {
        if (!cancelled) {
          setPasswordLogin(body.strategies.some((item) => item.id === PASSWORD_LOGIN_STRATEGY))
        }
      })
      .catch(() => {
        if (!cancelled) setPasswordLogin(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!passwordLogin) return
    if (!isLogin && (registrationOpen !== true || !acceptTerms)) return
    setError('')
    setBusy(true)
    try {
      const user = isLogin
        ? await api.login({ email, password })
        : await api.register({
            email,
            password,
            display_name: displayName,
            family_name: familyName,
            accept_terms: true,
          })
      setUser(user)
      navigate(afterAuthPath(user))
    } catch (err) {
      setError(apiErrorMessage(err, t))
    } finally {
      setBusy(false)
    }
  }

  const registerClosed = !isLogin && registrationOpen === false
  const registerLoading = !isLogin && registrationOpen === null

  const privacyLink = <LegalLinks className="auth-privacy" />
  const footer = isLogin ? (
    registrationOpen === true ? (
      <>
        {t('noAccount')} <Link to="/register">{t('register')}</Link>
        {privacyLink}
      </>
    ) : registrationOpen === false ? (
      <>
        <span>
          {t('registrationInviteOnlyHint')} <Link to="/request">{t('betaRequestTitle')}</Link>
        </span>
        {privacyLink}
      </>
    ) : (
      privacyLink
    )
  ) : (
    <>
      {t('haveAccount')} <Link to="/login">{t('login')}</Link>
      {privacyLink}
    </>
  )

  return (
    <AuthShell
      title={
        isLogin
          ? t('welcomeBack')
          : registerClosed
            ? t('registrationClosedTitle')
            : t('register')
      }
      subtitle={
        isLogin
          ? t('loginSubtitle')
          : registerClosed
            ? t('registrationInviteOnly')
            : t('registerSubtitle')
      }
      footer={footer}
    >
      {registerLoading && <LoadingState />}
      {registerClosed && (
        <Notice tone="info">
          {t('registrationInviteOnlyDetail')}{' '}
          <Link to="/request">{t('betaRequestTitle')}</Link>
        </Notice>
      )}
      {!passwordLogin && <Notice tone="info">{t('passwordLoginUnavailable')}</Notice>}
      {!registerLoading && !registerClosed && passwordLogin && (
        <AllRequiredFields>
          <form className="form" onSubmit={onSubmit}>
            {!isLogin && (
              <>
                <TextField
                  label={t('displayName')}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="name"
                  required
                />
                <TextField
                  label={t('familyName')}
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  required
                />
              </>
            )}
            <TextField
              label={t('email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <TextField
              label={t('password')}
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint={isLogin ? undefined : t('passwordHint')}
              required
              minLength={8}
            />
            {!isLogin && <TermsConsent checked={acceptTerms} onChange={setAcceptTerms} forFamily />}
            {error && <Notice tone="error">{error}</Notice>}
            <Button variant="primary" size="lg" type="submit" block busy={busy}>
              {isLogin ? t('login') : t('register')}
            </Button>
          </form>
        </AllRequiredFields>
      )}
    </AuthShell>
  )
}

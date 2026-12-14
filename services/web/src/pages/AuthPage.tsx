import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../auth'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'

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
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null)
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
    return () => {
      cancelled = true
    }
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!isLogin && registrationOpen !== true) return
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
          })
      setUser(user)
      navigate('/')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  const registerClosed = !isLogin && registrationOpen === false
  const registerLoading = !isLogin && registrationOpen === null

  const footer = isLogin ? (
    registrationOpen === true ? (
      <>
        {t('noAccount')} <Link to="/register">{t('register')}</Link>
      </>
    ) : registrationOpen === false ? (
      <span>{t('registrationInviteOnlyHint')}</span>
    ) : null
  ) : (
    <>
      {t('haveAccount')} <Link to="/login">{t('login')}</Link>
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
          {t('registrationInviteOnlyDetail')}
        </Notice>
      )}
      {!registerLoading && !registerClosed && (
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
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="primary" size="lg" type="submit" block busy={busy}>
            {isLogin ? t('login') : t('register')}
          </Button>
        </form>
      )}
      {registerClosed && (
        <p className="muted" style={{ marginTop: '1rem' }}>
          {t('haveAccount')} <Link to="/login">{t('login')}</Link>
        </p>
      )}
    </AuthShell>
  )
}

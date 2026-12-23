import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, PASSWORD_LOGIN_STRATEGY, type InvitePreview } from '../api'
import { useAuth } from '../auth'
import { afterAuthPath } from '../lib/registration'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { AllRequiredFields, TextField } from '../components/Field'
import { apiErrorMessage, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { Icon, type IconName } from '../components/Icon'
import { LegalLinks } from '../components/LegalLinks'
import { TermsConsent } from '../components/TermsConsent'
import { formatDate } from '../lib/format'
import './InvitePage.css'

const INVITE_POINTS = [
  { label: 'landingFeatureLogTitle', icon: 'baby' },
  { label: 'landingFeatureNudgeTitle', icon: 'bell' },
  { label: 'landingFeatureGrowthTitle', icon: 'sprout' },
  { label: 'landingFeatureAlbumTitle', icon: 'image' },
] as const satisfies ReadonlyArray<{ label: string; icon: IconName }>

export function InvitePage() {
  const { token = '' } = useParams()
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [passwordLogin, setPasswordLogin] = useState(true)

  useEffect(() => {
    if (!token) {
      setLoadError(t('inviteMissingToken'))
      return
    }
    let cancelled = false
    void api
      .previewInvite(token)
      .then((body) => {
        if (cancelled) return
        setPreview(body)
        if (body.email) setEmail(body.email)
      })
      .catch((err) => {
        if (cancelled) return
        setLoadError(errorMessage(err, t('inviteInvalid')))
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
  }, [token, t])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token || !preview || !passwordLogin || !acceptTerms) return
    setError('')
    setBusy(true)
    try {
      const user = await api.acceptInvite({
        token,
        email,
        password,
        display_name: displayName,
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

  const subtitle = preview?.family_name
    ? t('inviteSubtitleFamily', { family: preview.family_name })
    : t('inviteSubtitle')

  const hero = loadError ? undefined : preview ? (
    <InviteWelcome preview={preview} />
  ) : (
    <section className="auth-hero" aria-hidden="true" />
  )

  return (
    <AuthShell
      title={t('acceptInvite')}
      subtitle={subtitle}
      hero={hero}
      footer={<LegalLinks className="auth-privacy" />}
    >
      {loadError && <Notice tone="error">{loadError}</Notice>}
      {!loadError && !preview && <LoadingState />}
      {preview && !passwordLogin && <Notice tone="info">{t('passwordLoginUnavailable')}</Notice>}
      {preview && passwordLogin && (
        <AllRequiredFields>
          <form className="form" onSubmit={onSubmit}>
            <TextField
              label={t('displayName')}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="name"
              hint={t('inviteDisplayNameHint')}
              autoFocus={preview.email_bound}
              required
            />
            <TextField
              label={t('email')}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus={!preview.email_bound}
              readOnly={preview.email_bound}
              hint={preview.email_bound ? t('inviteEmailBoundHint') : undefined}
              required
            />
            <TextField
              label={t('password')}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint={t('passwordHint')}
              required
              minLength={8}
            />
            <TermsConsent
              checked={acceptTerms}
              onChange={setAcceptTerms}
              forFamily={preview.new_family === true}
            />
            {error && <Notice tone="error">{error}</Notice>}
            <Button variant="primary" size="lg" type="submit" block busy={busy}>
              {t('acceptInvite')}
            </Button>
          </form>
        </AllRequiredFields>
      )}
    </AuthShell>
  )
}

function InviteWelcome({ preview }: { preview: InvitePreview }) {
  const { t, i18n } = useTranslation()
  return (
    <section className="auth-hero invite-welcome">
      <p className="auth-kicker">{t('inviteWelcomeKicker')}</p>
      <h1 className="auth-headline invite-welcome-headline">
        {preview.family_name
          ? t('inviteWelcomeTitleFamily', { family: preview.family_name })
          : t('inviteWelcomeTitle')}
      </h1>
      <p className="auth-lede invite-welcome-lede">{t('inviteWelcomeLede')}</p>
      <ul className="invite-welcome-points">
        {INVITE_POINTS.map((item) => (
          <li key={item.label}>
            <span className="invite-welcome-icon">
              <Icon name={item.icon} />
            </span>
            {t(item.label)}
          </li>
        ))}
      </ul>
      <p className="invite-welcome-note">
        {t('inviteWelcomeQuick')}{' '}
        {t('inviteWelcomeExpires', { date: formatDate(preview.expires_at, i18n.language) })}
      </p>
    </section>
  )
}

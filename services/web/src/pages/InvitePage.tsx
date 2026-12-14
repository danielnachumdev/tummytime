import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type InvitePreview } from '../api'
import { useAuth } from '../auth'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { errorMessage, Notice } from '../components/Feedback'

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
    return () => {
      cancelled = true
    }
  }, [token, t])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token || !preview) return
    setError('')
    setBusy(true)
    try {
      const user = await api.acceptInvite({
        token,
        email,
        password,
        display_name: displayName,
      })
      setUser(user)
      navigate('/')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  const subtitle = preview?.family_name
    ? t('inviteSubtitleFamily', { family: preview.family_name })
    : t('inviteSubtitle')

  return (
    <AuthShell title={t('acceptInvite')} subtitle={subtitle}>
      {loadError && <Notice tone="error">{loadError}</Notice>}
      {!loadError && !preview && <p className="muted">{t('loading')}</p>}
      {preview && (
        <form className="form" onSubmit={onSubmit}>
          <TextField
            label={t('displayName')}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="name"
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
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="primary" size="lg" type="submit" block busy={busy}>
            {t('acceptInvite')}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

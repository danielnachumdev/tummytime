import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../auth'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'
import { needsEmailConfirm } from '../lib/registration'

export function ConfirmEmailPage() {
  const { t } = useTranslation()
  const { user, loading, setUser } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const next = await api.confirmEmail(code.trim())
      setUser(next)
      navigate('/', { replace: true })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  async function resend() {
    setError('')
    setNotice('')
    setResending(true)
    try {
      const result = await api.resendEmailCode()
      if (result.status === 'completed') {
        const me = await api.me()
        setUser(me)
        navigate('/', { replace: true })
        return
      }
      setNotice(t('confirmEmailSent'))
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setResending(false)
    }
  }

  async function signOut() {
    setBusy(true)
    try {
      await api.logout()
      setUser(null)
      navigate('/login', { replace: true })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
      setBusy(false)
    }
  }

  if (loading) return <LoadingState fullscreen />
  if (!user) return <Navigate to="/login" replace />
  if (!needsEmailConfirm(user)) return <Navigate to="/" replace />

  return (
    <AuthShell
      title={t('confirmEmailTitle')}
      subtitle={t('confirmEmailSubtitle', { email: user.email })}
    >
      <form className="form" onSubmit={(e) => void onSubmit(e)}>
        <TextField
          label={t('confirmEmailCode')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          minLength={6}
          maxLength={6}
        />
        {error && <Notice tone="error">{error}</Notice>}
        {notice && <Notice tone="info">{notice}</Notice>}
        <Button variant="primary" size="lg" type="submit" block busy={busy}>
          {t('confirmEmailSubmit')}
        </Button>
      </form>
      <div className="confirm-email-actions">
        <Button variant="secondary" type="button" busy={resending} onClick={() => void resend()}>
          {t('confirmEmailResend')}
        </Button>
        <Button variant="ghost" type="button" disabled={busy} onClick={() => void signOut()}>
          {t('logout')}
        </Button>
      </div>
    </AuthShell>
  )
}

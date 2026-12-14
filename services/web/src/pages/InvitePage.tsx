import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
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
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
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

  return (
    <AuthShell title={t('acceptInvite')} subtitle={t('inviteSubtitle')}>
      <form className="form" onSubmit={onSubmit}>
        <TextField
          label={t('displayName')}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          autoComplete="name"
          required
        />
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
    </AuthShell>
  )
}

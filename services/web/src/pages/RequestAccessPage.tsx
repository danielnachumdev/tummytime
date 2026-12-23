import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { TextAreaField, TextField } from '../components/Field'
import { errorMessage, Notice } from '../components/Feedback'

export function RequestAccessPage() {
  const { t, i18n } = useTranslation()
  const [familyName, setFamilyName] = useState('')
  const [email, setEmail] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.requestBetaAccess({
        family_name: familyName.trim(),
        email,
        locale: i18n.language === 'he' ? 'he' : 'en',
        note: note.trim() ? note.trim() : null,
      })
      setSent(true)
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={t('betaRequestTitle')}
      subtitle={t('betaRequestSubtitle')}
      footer={
        <>
          {t('haveAccount')} <Link to="/login">{t('login')}</Link>
          <span className="auth-privacy">
            <Link to="/privacy">{t('privacyLink')}</Link>
          </span>
        </>
      }
    >
      {sent ? (
        <Notice tone="success" title={t('betaRequestSentTitle')}>
          {t('betaRequestSentBody')}
        </Notice>
      ) : (
        <form className="form" onSubmit={(e) => void onSubmit(e)}>
          <TextField
            label={t('betaRequestFamilyNameLabel')}
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder={t('betaRequestFamilyNamePlaceholder')}
            hint={t('betaRequestFamilyNameHint')}
            autoComplete="off"
            maxLength={200}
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
          <TextAreaField
            label={t('betaRequestNote')}
            optional
            value={note}
            onChange={(e) => setNote(e.target.value)}
            hint={t('betaRequestNoteHint')}
            maxLength={500}
          />
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="primary" size="lg" type="submit" block busy={busy}>
            {t('betaRequestSubmit')}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

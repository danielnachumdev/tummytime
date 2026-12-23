import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { api } from '../api'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { TextAreaField, TextField } from '../components/Field'
import { errorMessage, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { LegalLinks } from '../components/LegalLinks'
import './RequestAccessPage.css'

export function RequestAccessPage() {
  const { t, i18n } = useTranslation()
  const [familyName, setFamilyName] = useState('')
  const [email, setEmail] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const sent = sentTo !== null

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
      setSentTo(email.trim())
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
          <LegalLinks className="auth-privacy" />
        </>
      }
    >
      {sent ? (
        <div className="request-sent">
          <Notice tone="success" title={t('betaRequestSentTitle')}>
            <p>
              <Trans
                i18nKey="betaRequestSentEmail"
                values={{ email: sentTo }}
                components={{ email: <bdi className="request-sent-email" /> }}
              />
            </p>
          </Notice>
          <section className="request-sent-next" aria-labelledby="request-sent-next-title">
            <h2 id="request-sent-next-title" className="request-sent-next-title">
              <Icon name="mail" size={18} />
              {t('betaRequestNextTitle')}
            </h2>
            <ol className="request-sent-steps">
              <li>{t('betaRequestNextReview')}</li>
              <li>{t('betaRequestNextApproved')}</li>
              <li>{t('betaRequestNextSpam')}</li>
            </ol>
          </section>
        </div>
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
          <p className="request-legal-note">
            <Trans
              i18nKey="betaRequestLegalNote"
              components={{ privacy: <Link to="/privacy" />, terms: <Link to="/terms" /> }}
            />
          </p>
        </form>
      )}
    </AuthShell>
  )
}

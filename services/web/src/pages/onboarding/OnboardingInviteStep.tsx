import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { errorMessage, Notice } from '../../components/Feedback'
import {
  InviteDelivery,
  inviteDeliveryOf,
  type InviteDeliveryState,
} from '../../components/InviteDelivery'

type Props = {
  delivery: InviteDeliveryState | null
  onDelivery: (delivery: InviteDeliveryState) => void
}

export function OnboardingInviteStep({ delivery, onDelivery }: Props) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const hasEmail = email.trim() !== ''

  function create(e: FormEvent) {
    e.preventDefault()
    void (async () => {
      setError('')
      setBusy(true)
      try {
        onDelivery(inviteDeliveryOf(await api.createInvite(email.trim() || null)))
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
      } finally {
        setBusy(false)
      }
    })()
  }

  function resend() {
    if (!delivery) return
    void (async () => {
      setError('')
      setResending(true)
      try {
        onDelivery(inviteDeliveryOf(await api.resendInvite(delivery.inviteId)))
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
      } finally {
        setResending(false)
      }
    })()
  }

  return (
    <section className="onboarding-section">
      {error && <Notice tone="error">{error}</Notice>}
      {delivery ? (
        <>
          <InviteDelivery delivery={delivery} onResend={resend} resendBusy={resending} />
          <p>
            {delivery.status === 'sent' ? t('coparentInviteEmailedNote') : t('coparentInviteCodeNote')}
          </p>
        </>
      ) : (
        <form className="form" onSubmit={create}>
          <TextField
            label={t('coparentInviteEmail')}
            optional
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            hint={t('coparentInviteEmailHint')}
            placeholder="partner@example.com"
          />
          <Button variant="primary" type="submit" icon={hasEmail ? 'mail' : 'link'} busy={busy}>
            {hasEmail ? t('sendInvite') : t('createInviteLink')}
          </Button>
        </form>
      )}
    </section>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { CoparentInviteForm } from '../../components/CoparentInviteForm'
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
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')

  async function create(email: string | null): Promise<boolean> {
    setError('')
    try {
      onDelivery(inviteDeliveryOf(await api.createInvite(email)))
      return true
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
      return false
    }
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
        <CoparentInviteForm onCreate={create} />
      )}
    </section>
  )
}

import { useTranslation } from 'react-i18next'
import type { EmailStatus, FamilyInviteCreated } from '../api'
import { Button } from './Button'
import { CopyField } from './CopyField'
import { Notice } from './Feedback'
import './InviteDelivery.css'

export type InviteDeliveryState = {
  inviteId: number
  email: string | null
  status: EmailStatus
  link: string
}

export function inviteDeliveryOf(created: FamilyInviteCreated): InviteDeliveryState {
  return {
    inviteId: created.id,
    email: created.email,
    status: created.email_status,
    link: `${window.location.origin}${created.accept_path}`,
  }
}

type Props = {
  delivery: InviteDeliveryState
  onResend: () => void
  resendBusy?: boolean
}

/** Emailed / failed / not-configured outcome for a new invite, with copy link as fallback. */
export function InviteDelivery({ delivery, onResend, resendBusy }: Props) {
  const { t } = useTranslation()
  const { email, status, link } = delivery
  const copy = (subtle: boolean) => (
    <CopyField value={link} label={t('inviteLink')} copiedMessage={t('copyInvite')} subtle={subtle} />
  )

  if (status === 'no_email' || !email) return copy(false)

  const canResend = status === 'sent' || status === 'failed'
  return (
    <div className="invite-delivery">
      {status === 'sent' && (
        <Notice tone="success">
          <p>{t('inviteEmailedTo', { email })}</p>
        </Notice>
      )}
      {status === 'failed' && (
        <Notice tone="warning">
          <p>{t('inviteEmailFailed', { email })}</p>
        </Notice>
      )}
      {status === 'not_configured' && (
        <Notice tone="info">
          <p>{t('inviteEmailNotConfigured')}</p>
        </Notice>
      )}
      {canResend && (
        <Button
          variant="secondary"
          size="sm"
          icon="mail"
          busy={resendBusy}
          onClick={onResend}
        >
          {t('inviteResendEmail')}
        </Button>
      )}
      <p className="invite-delivery-fallback">
        {status === 'sent' ? t('inviteCopyFallback') : t('inviteCopyManual')}
      </p>
      {copy(status === 'sent')}
    </div>
  )
}

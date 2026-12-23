import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type BetaAccessRejected, type BetaAccessRequest } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { CopyField } from '../../components/CopyField'
import { EmptyState, Notice } from '../../components/Feedback'
import { InviteDelivery, type InviteDeliveryState } from '../../components/InviteDelivery'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { formatDate, parseApiDate } from '../../lib/format'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'
import './AdminBetaRequestsSection.css'

const STATUS_TONE: Record<BetaAccessRequest['status'], string | undefined> = {
  pending: 'brand',
  approved: 'success',
  rejected: undefined,
  waitlisted: 'milestone',
}

type Rejection = { name: string; email: string; result: BetaAccessRejected }

function requestName(request: BetaAccessRequest): string {
  return request.family_name ?? request.display_name ?? request.email
}

export function AdminBetaRequestsSection({ data, busy, run }: AdminSectionProps) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [delivery, setDelivery] = useState<InviteDeliveryState | null>(null)
  const [rejection, setRejection] = useState<Rejection | null>(null)

  function approve(request: BetaAccessRequest) {
    void run(
      `beta-${request.id}`,
      async () => {
        const { invite } = await api.admin.approveBetaRequest(request.id)
        setRejection(null)
        setDelivery({
          inviteId: invite.id,
          email: invite.email,
          status: invite.email_status,
          link: `${window.location.origin}${invite.accept_path}`,
        })
      },
      t('adminBetaApproved'),
    )
  }

  function resend() {
    if (!delivery) return
    void run(
      'beta-resend',
      async () => {
        const invite = await api.admin.resendInvite(delivery.inviteId)
        setDelivery({
          ...delivery,
          status: invite.email_status,
          link: `${window.location.origin}${invite.accept_path}`,
        })
      },
      t('inviteResent'),
    )
  }

  function reject(request: BetaAccessRequest) {
    void (async () => {
      const ok = await confirm({
        title: t('adminBetaReject'),
        message: t('adminBetaRejectBody', { name: requestName(request) }),
        confirmLabel: t('adminBetaReject'),
        danger: true,
      })
      if (!ok) return
      await run(
        `beta-${request.id}`,
        async () => {
          const result = await api.admin.rejectBetaRequest(request.id)
          setDelivery(null)
          setRejection({ name: requestName(request), email: request.email, result })
        },
        t('adminBetaRejected'),
      )
    })()
  }

  const when = (iso: string) => formatDate(parseApiDate(iso), i18n.language)
  const pending = data.betaRequests.filter((row) => row.status === 'pending')
  const waitlisted = data.betaRequests.filter((row) => row.status === 'waitlisted')
  const reviewed = data.betaRequests.filter(
    (row) => row.status === 'approved' || row.status === 'rejected',
  )

  function reviewButtons(request: BetaAccessRequest, canReject: boolean) {
    return (
      <div className="beta-request-actions">
        <Button
          variant="primary"
          size="sm"
          busy={busy === `beta-${request.id}`}
          onClick={() => approve(request)}
        >
          {t('adminBetaApprove')}
        </Button>
        {canReject && (
          <Button
            variant="ghost"
            size="sm"
            busy={busy === `beta-${request.id}`}
            onClick={() => reject(request)}
          >
            {t('adminBetaReject')}
          </Button>
        )}
      </div>
    )
  }

  return (
    <>
      {confirmDialog}
      <Section
        title={t('adminBetaTitle')}
        icon="userPlus"
        id="admin-beta"
        description={t('adminBetaHint')}
      >
        {delivery && (
          <InviteDelivery
            delivery={delivery}
            onResend={resend}
            resendBusy={busy === 'beta-resend'}
          />
        )}
        {rejection && <RejectionNotice rejection={rejection} />}
        <h3 className="admin-subheading">{t('adminBetaPendingTitle')}</h3>
        {pending.length === 0 ? (
          <EmptyState icon="userPlus" title={t('adminBetaEmpty')} />
        ) : (
          <List label={t('adminBetaPendingTitle')}>
            {pending.map((request) => (
              <ListRow
                key={request.id}
                icon="userPlus"
                tone="brand"
                title={<RequestTitle request={request} />}
                meta={[request.locale, when(request.created_at)].join(' · ')}
                below={reviewButtons(request, true)}
              >
                <RequestDetails request={request} />
              </ListRow>
            ))}
          </List>
        )}
        {waitlisted.length > 0 && (
          <>
            <h3 className="admin-subheading">{t('adminBetaWaitlistTitle')}</h3>
            <List label={t('adminBetaWaitlistTitle')}>
              {waitlisted.map((request) => (
                <ListRow
                  key={request.id}
                  icon="clock"
                  tone="milestone"
                  title={<RequestTitle request={request} />}
                  meta={[
                    request.locale,
                    t('adminBetaWaitlistedOn', {
                      when: when(request.waitlisted_at ?? request.created_at),
                    }),
                  ].join(' · ')}
                  below={reviewButtons(request, false)}
                >
                  <RequestDetails request={request} />
                </ListRow>
              ))}
            </List>
          </>
        )}
        {reviewed.length > 0 && (
          <>
            <h3 className="admin-subheading">{t('adminBetaReviewedTitle')}</h3>
            <List label={t('adminBetaReviewedTitle')}>
              {reviewed.map((request) => (
                <ListRow
                  key={request.id}
                  icon="userPlus"
                  title={<RequestTitle request={request} />}
                  meta={[request.locale, when(request.reviewed_at ?? request.created_at)].join(' · ')}
                >
                  <RequestDetails request={request} />
                  <span className="beta-request-status">
                    <Badge variant="tag" tone={STATUS_TONE[request.status]}>
                      {t(`adminBetaStatus_${request.status}`)}
                    </Badge>
                  </span>
                </ListRow>
              ))}
            </List>
          </>
        )}
      </Section>
    </>
  )
}

function RequestTitle({ request }: { request: BetaAccessRequest }) {
  const { t } = useTranslation()
  if (request.family_name) return <>{request.family_name}</>
  return (
    <>
      {requestName(request)}{' '}
      <span className="beta-request-legacy">{t('adminBetaLegacyName')}</span>
    </>
  )
}

function RequestDetails({ request }: { request: BetaAccessRequest }) {
  const { t } = useTranslation()
  return (
    <dl className="beta-request-details">
      <div>
        <dt>{t('email')}</dt>
        <dd>
          <bdi>{request.email}</bdi>
        </dd>
      </div>
      <div>
        <dt>{t('adminBetaNote')}</dt>
        <dd className="beta-request-note" dir={request.note ? 'auto' : undefined}>
          {request.note || '—'}
        </dd>
      </div>
    </dl>
  )
}

function RejectionNotice({ rejection }: { rejection: Rejection }) {
  const { t } = useTranslation()
  const { name, email, result } = rejection
  if (result.email_status === 'sent') {
    return (
      <Notice tone="success">
        <p>{t('adminBetaRejectionEmailed', { email })}</p>
      </Notice>
    )
  }
  const link = `${window.location.origin}${result.waitlist_path}`
  return (
    <div className="invite-delivery">
      <Notice tone={result.email_status === 'failed' ? 'warning' : 'info'}>
        <p>
          {result.email_status === 'failed'
            ? t('adminBetaRejectionFailed', { name, email })
            : t('adminBetaRejectionNotConfigured', { name })}
        </p>
      </Notice>
      <CopyField
        value={link}
        label={t('adminBetaWaitlistLink')}
        copiedMessage={t('adminBetaWaitlistLinkCopied')}
        subtle
      />
    </div>
  )
}

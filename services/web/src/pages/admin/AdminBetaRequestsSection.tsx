import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type BetaAccessRequest } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { CopyField } from '../../components/CopyField'
import { EmptyState } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { formatDate, parseApiDate } from '../../lib/format'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'

const STATUS_TONE: Record<BetaAccessRequest['status'], string | undefined> = {
  pending: 'brand',
  approved: 'success',
  rejected: undefined,
}

export function AdminBetaRequestsSection({ data, busy, run }: AdminSectionProps) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [link, setLink] = useState('')

  function approve(request: BetaAccessRequest) {
    void run(
      `beta-${request.id}`,
      async () => {
        const approved = await api.admin.approveBetaRequest(request.id)
        setLink(`${window.location.origin}${approved.invite.accept_path}`)
      },
      t('adminBetaApproved'),
    )
  }

  function reject(request: BetaAccessRequest) {
    void (async () => {
      const ok = await confirm({
        title: t('adminBetaReject'),
        message: t('adminBetaRejectBody', { name: request.display_name }),
        confirmLabel: t('adminBetaReject'),
        danger: true,
      })
      if (!ok) return
      await run(`beta-${request.id}`, async () => {
        await api.admin.rejectBetaRequest(request.id)
      }, t('adminBetaRejected'))
    })()
  }

  const when = (iso: string) => formatDate(parseApiDate(iso), i18n.language)
  const pending = data.betaRequests.filter((row) => row.status === 'pending')

  return (
    <>
      {confirmDialog}
      <Section
        title={t('adminBetaTitle')}
        icon="userPlus"
        id="admin-beta"
        description={t('adminBetaHint')}
      >
        {link && <CopyField value={link} label={t('inviteLink')} copiedMessage={t('copyInvite')} />}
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
                title={request.display_name}
                meta={[request.email, request.locale, when(request.created_at)].join(' · ')}
                trailing={
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      busy={busy === `beta-${request.id}`}
                      onClick={() => approve(request)}
                    >
                      {t('adminBetaApprove')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      busy={busy === `beta-${request.id}`}
                      onClick={() => reject(request)}
                    >
                      {t('adminBetaReject')}
                    </Button>
                  </>
                }
              >
                {request.note && <span>{request.note}</span>}
              </ListRow>
            ))}
          </List>
        )}
        {data.betaRequests.some((row) => row.status !== 'pending') && (
          <>
            <h3 className="admin-subheading">{t('adminBetaReviewedTitle')}</h3>
            <List label={t('adminBetaReviewedTitle')}>
              {data.betaRequests
                .filter((row) => row.status !== 'pending')
                .map((request) => (
                  <ListRow
                    key={request.id}
                    icon="userPlus"
                    title={request.display_name}
                    meta={[request.email, t(`adminBetaStatus_${request.status}`)].join(' · ')}
                  >
                    <Badge variant="tag" tone={STATUS_TONE[request.status]}>
                      {t(`adminBetaStatus_${request.status}`)}
                    </Badge>
                  </ListRow>
                ))}
            </List>
          </>
        )}
      </Section>
    </>
  )
}

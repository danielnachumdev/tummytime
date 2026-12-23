import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AdminInvite, type AdminInviteCreated } from '../../api'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { FieldRow, SelectField, TextField } from '../../components/Field'
import { EmptyState } from '../../components/Feedback'
import { InviteDelivery, type InviteDeliveryState } from '../../components/InviteDelivery'
import { List, ListRow } from '../../components/List'
import { Section } from '../../components/Section'
import { formatDate, parseApiDate } from '../../lib/format'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { membershipRoles, roleLabel } from './adminLabels'
import type { AdminSectionProps } from '../../hooks/useAdminConsole'
import './AdminInvitesSection.css'

const STATUS_TONE: Record<AdminInvite['status'], string | undefined> = {
  pending: 'brand',
  accepted: 'success',
  expired: undefined,
}

type Props = AdminSectionProps & { defaultFamilyId: number | null }

export function AdminInvitesSection({ data, busy, run, defaultFamilyId }: Props) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [familyId, setFamilyId] = useState(
    String(defaultFamilyId ?? data.families[0]?.id ?? ''),
  )
  const [role, setRole] = useState('parent')
  const [email, setEmail] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [familyEmail, setFamilyEmail] = useState('')
  const [delivery, setDelivery] = useState<InviteDeliveryState | null>(null)
  const [familyDelivery, setFamilyDelivery] = useState<InviteDeliveryState | null>(null)
  const roles = membershipRoles(data.roles)

  const deliveryOf = (created: AdminInviteCreated): InviteDeliveryState => ({
    inviteId: created.id,
    email: created.email,
    status: created.email_status,
    link: `${window.location.origin}${created.accept_path}`,
  })

  function resend(current: InviteDeliveryState, update: (next: InviteDeliveryState) => void) {
    void run(
      `invite-resend-${current.inviteId}`,
      async () => {
        update(deliveryOf(await api.admin.resendInvite(current.inviteId)))
      },
      t('inviteResent'),
    )
  }

  function create(e: FormEvent) {
    e.preventDefault()
    if (!familyId) return
    void run(
      'invite-new',
      async () => {
        const created = await api.admin.createInvite({
          family_id: Number(familyId),
          role,
          email: email.trim() ? email.trim() : null,
        })
        setDelivery(deliveryOf(created))
        setEmail('')
      },
      t('adminInviteCreated'),
    )
  }

  function createFamily(e: FormEvent) {
    e.preventDefault()
    if (!familyName.trim()) return
    void run(
      'invite-family',
      async () => {
        const created = await api.admin.createFamilyInvite({
          family_name: familyName.trim(),
          email: familyEmail.trim() ? familyEmail.trim() : null,
        })
        setFamilyDelivery(deliveryOf(created))
        setFamilyName('')
        setFamilyEmail('')
      },
      t('adminInviteCreated'),
    )
  }

  function revoke(invite: AdminInvite) {
    void (async () => {
      const ok = await confirm({
        title: t('revoke'),
        message: t('adminRevokeInviteBody'),
        confirmLabel: t('revoke'),
        danger: true,
      })
      if (!ok) return
      await run(
        `invite-${invite.id}`,
        async () => {
          await api.admin.revokeInvite(invite.id)
        },
        t('adminInviteRevoked'),
      )
    })()
  }

  const when = (iso: string) => formatDate(parseApiDate(iso), i18n.language)

  return (
    <>
      {confirmDialog}
      <Section
        title={t('adminInvitesTitle')}
        icon="userPlus"
        id="admin-invites"
        description={t('adminInvitesHint')}
      >
      <form className="form" onSubmit={create}>
        <FieldRow>
          <SelectField
            label={t('adminFamily')}
            value={familyId}
            onChange={(e) => setFamilyId(e.target.value)}
            required
          >
            {data.families.map((family) => (
              <option key={family.id} value={family.id}>
                {family.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('adminRole')} value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.name}>
                {roleLabel(t, r.name)}
              </option>
            ))}
          </SelectField>
        </FieldRow>
        <TextField
          label={t('inviteEmailOptional')}
          optional
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={t('inviteEmailOptionalHint')}
          placeholder="partner@example.com"
          maxLength={320}
        />
        <Button
          variant={delivery ? 'secondary' : 'primary'}
          type="submit"
          icon="link"
          disabled={!familyId}
          busy={busy === 'invite-new'}
        >
          {t('createInviteLink')}
        </Button>
      </form>
      {delivery && (
        <InviteDelivery
          delivery={delivery}
          onResend={() => resend(delivery, setDelivery)}
          resendBusy={busy === `invite-resend-${delivery.inviteId}`}
        />
      )}
      </Section>

      <Section
        title={t('adminNewFamilyInviteTitle')}
        icon="home"
        id="admin-new-family-invite"
        description={t('adminNewFamilyInviteHint')}
      >
        <form className="form" onSubmit={createFamily}>
          <TextField
            label={t('familyName')}
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            required
          />
          <TextField
            label={t('inviteEmailOptional')}
            optional
            type="email"
            inputMode="email"
            autoComplete="off"
            value={familyEmail}
            onChange={(e) => setFamilyEmail(e.target.value)}
            hint={t('inviteEmailOptionalHint')}
            placeholder="parent@example.com"
          />
          <Button
            variant="primary"
            type="submit"
            icon="userPlus"
            busy={busy === 'invite-family'}
          >
            {t('adminNewFamilyInviteSubmit')}
          </Button>
        </form>
        {familyDelivery && (
          <InviteDelivery
            delivery={familyDelivery}
            onResend={() => resend(familyDelivery, setFamilyDelivery)}
            resendBusy={busy === `invite-resend-${familyDelivery.inviteId}`}
          />
        )}
      </Section>

      <Section title={t('adminInvitesListTitle')} icon="link" id="admin-invites-list">
      {data.invites.length === 0 ? (
        <EmptyState icon="link" title={t('adminInvitesEmpty')} />
      ) : (
        <List label={t('adminInvitesListTitle')}>
          {data.invites.map((invite) => (
            <ListRow
              key={invite.id}
              icon="link"
              tone={invite.status === 'pending' ? 'brand' : undefined}
              title={invite.email ? <bdi>{invite.email}</bdi> : t('adminInviteOpenLink')}
              meta={[
                invite.family_name ?? t('adminNoFamily'),
                roleLabel(t, invite.role),
                invite.status === 'accepted' && invite.accepted_at
                  ? t('adminInviteAccepted', { when: when(invite.accepted_at) })
                  : t('adminInviteExpires', { when: when(invite.expires_at) }),
                invite.status === 'pending' && invite.emailed_at ? t('inviteEmailedBadge') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={
                invite.status === 'pending' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    busy={busy === `invite-${invite.id}`}
                    onClick={() => revoke(invite)}
                  >
                    {t('revoke')}
                  </Button>
                ) : undefined
              }
            >
              <span>
                <Badge variant="tag" tone={STATUS_TONE[invite.status]}>
                  {t(`adminInviteStatus_${invite.status}`)}
                </Badge>
              </span>
            </ListRow>
          ))}
        </List>
      )}
      </Section>
    </>
  )
}

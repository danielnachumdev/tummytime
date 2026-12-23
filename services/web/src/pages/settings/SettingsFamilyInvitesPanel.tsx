import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FamilyInvite, type FamilyInviteCreated } from '../../api'
import { Button } from '../../components/Button'
import { Disclosure } from '../../components/Disclosure'
import { TextField } from '../../components/Field'
import { errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { InviteDelivery, type InviteDeliveryState } from '../../components/InviteDelivery'
import { List, ListRow } from '../../components/List'
import { formatDate, parseApiDate } from '../../lib/format'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { useToast } from '../../components/Toast'

function deliveryOf(created: FamilyInviteCreated): InviteDeliveryState {
  return {
    inviteId: created.id,
    email: created.email,
    status: created.email_status,
    link: `${window.location.origin}${created.accept_path}`,
  }
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsFamilyInvitesPanel({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const toast = useToast()
  const [invites, setInvites] = useState<FamilyInvite[]>([])
  const [email, setEmail] = useState('')
  const [delivery, setDelivery] = useState<InviteDeliveryState | null>(null)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setInvites(await api.listInvites())
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError('')
    void load()
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [load, open, t])

  function create(e: FormEvent) {
    e.preventDefault()
    void (async () => {
      setError('')
      setBusy(true)
      try {
        const created = await api.createInvite(email.trim() || null)
        setDelivery(deliveryOf(created))
        setEmail('')
        await load()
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
        setDelivery(deliveryOf(await api.resendInvite(delivery.inviteId)))
        toast({ message: t('inviteResent') })
        await load()
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
      } finally {
        setResending(false)
      }
    })()
  }

  function revoke(invite: FamilyInvite) {
    void (async () => {
      const ok = await confirm({
        title: t('revoke'),
        message: t('adminRevokeInviteBody'),
        confirmLabel: t('revoke'),
        danger: true,
      })
      if (!ok) return
      try {
        await api.revokeInvite(invite.id)
        await load()
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
      }
    })()
  }

  const pending = invites.filter((row) => row.status === 'pending')
  const hasEmail = email.trim() !== ''

  return (
    <Disclosure
      id="family-invites"
      icon="userPlus"
      label={t('invite')}
      meta={pending.length ? t('familyInvitePending', { n: pending.length }) : t('familyInviteNone')}
      open={open}
      onOpenChange={onOpenChange}
    >
      {confirmDialog}
      <p className="settings-panel-hint">{t('familyInviteHint')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      {loading && <LoadingState />}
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
      {delivery && (
        <>
          <InviteDelivery delivery={delivery} onResend={resend} resendBusy={resending} />
          <p className="settings-panel-hint">
            {delivery.status === 'sent' ? t('coparentInviteEmailedNote') : t('coparentInviteCodeNote')}
          </p>
        </>
      )}
      {pending.length > 0 && (
        <List label={t('invite')}>
          {pending.map((invite) => (
            <ListRow
              key={invite.id}
              icon="link"
              title={invite.email ? <bdi>{invite.email}</bdi> : t('adminInviteOpenLink')}
              meta={[
                t('adminInviteExpires', {
                  when: formatDate(parseApiDate(invite.expires_at), i18n.language),
                }),
                invite.emailed_at ? t('inviteEmailedBadge') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              trailing={
                <Button variant="ghost" size="sm" onClick={() => revoke(invite)}>
                  {t('revoke')}
                </Button>
              }
            />
          ))}
        </List>
      )}
    </Disclosure>
  )
}

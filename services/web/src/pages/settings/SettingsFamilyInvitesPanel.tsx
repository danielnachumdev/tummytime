import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FamilyInvite } from '../../api'
import { Button } from '../../components/Button'
import { CopyField } from '../../components/CopyField'
import { Disclosure } from '../../components/Disclosure'
import { TextField } from '../../components/Field'
import { errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { List, ListRow } from '../../components/List'
import { formatDate, parseApiDate } from '../../lib/format'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsFamilyInvitesPanel({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const [invites, setInvites] = useState<FamilyInvite[]>([])
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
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
        const created = await api.createInvite(email.trim() ? email.trim() : null)
        setLink(`${window.location.origin}${created.accept_path}`)
        setEmail('')
        await load()
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
      } finally {
        setBusy(false)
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
          label={t('inviteEmailOptional')}
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={t('inviteEmailOptionalHint')}
          placeholder="partner@example.com"
        />
        <Button variant="primary" type="submit" icon="link" busy={busy}>
          {t('createInviteLink')}
        </Button>
      </form>
      {link && <CopyField value={link} label={t('inviteLink')} copiedMessage={t('copyInvite')} />}
      {pending.length > 0 && (
        <List label={t('invite')}>
          {pending.map((invite) => (
            <ListRow
              key={invite.id}
              icon="link"
              title={invite.email ? <bdi>{invite.email}</bdi> : t('adminInviteOpenLink')}
              meta={t('adminInviteExpires', {
                when: formatDate(parseApiDate(invite.expires_at), i18n.language),
              })}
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

import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  api,
  type FamilyInviteAdmin,
  type FamilyMember,
  type FamilyMembershipRole,
} from '../api'
import { useAuth } from '../auth'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { useToast } from '../components/Toast'
import { formatDate, parseApiDate } from '../lib/format'
import './AdminAccessPage.css'

function hasAdmin(user: { permissions?: string[] } | null): boolean {
  return Boolean(user?.permissions?.includes('users:admin'))
}

export function AdminAccessPage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  const canAdmin = hasAdmin(user)

  const [members, setMembers] = useState<FamilyMember[] | null>(null)
  const [invites, setInvites] = useState<FamilyInviteAdmin[] | null>(null)
  const [roles, setRoles] = useState<FamilyMembershipRole[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!canAdmin) {
      setMembers([])
      setInvites([])
      return
    }
    const [memberRows, inviteRows, roleRows] = await Promise.all([
      api.listAdminMembers(),
      api.listAdminInvites(),
      api.listAdminMembershipRoles(),
    ])
    setMembers(memberRows)
    setInvites(inviteRows)
    setRoles(roleRows)
  }, [canAdmin])

  useEffect(() => {
    void load().catch((err: unknown) => setError(errorMessage(err, t('adminLoadFailed'))))
  }, [load, t])

  if (!canAdmin) {
    return <Navigate to="/settings" replace />
  }

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setBusy(false)
    }
  }

  function onRoleChange(member: FamilyMember, role: 'admin' | 'parent') {
    if (role === member.role) return
    void run(async () => {
      await api.updateAdminMemberRole(member.membership_id, role)
      await load()
      toast({ message: t('adminRoleUpdated', { name: member.display_name }) })
    })
  }

  function onRevokeMember(member: FamilyMember) {
    if (member.user_id === user?.id) return
    if (!window.confirm(t('adminRevokeMemberBody', { name: member.display_name }))) return
    void run(async () => {
      await api.revokeAdminMember(member.membership_id)
      await load()
      toast({ message: t('adminMemberRevoked', { name: member.display_name }) })
    })
  }

  function onRevokeInvite(invite: FamilyInviteAdmin) {
    if (!window.confirm(t('adminRevokeInviteBody'))) return
    void run(async () => {
      await api.revokeAdminInvite(invite.id)
      await load()
      toast({ message: t('adminInviteRevoked') })
    })
  }

  const pendingInvites = (invites ?? []).filter((inv) => inv.accepted_at == null)
  const roleLabel = (name: string) =>
    name === 'admin' ? t('adminRoleAdmin') : name === 'parent' ? t('adminRoleParent') : name

  return (
    <>
      <PageHeader title={t('adminTitle')} subtitle={t('adminSubtitle')} backTo="/settings" />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('adminMembersTitle')} icon="user" id="admin-members" description={t('adminMembersHint')}>
        {members == null ? (
          <p className="setting-hint">{t('loading')}</p>
        ) : members.length === 0 ? (
          <EmptyState icon="user" title={t('adminMembersEmpty')} />
        ) : (
          <List>
            {members.map((member) => {
              const isSelf = member.user_id === user?.id
              return (
                <ListRow
                  key={member.membership_id}
                  icon="user"
                  tone={member.role === 'admin' ? 'brand' : undefined}
                  title={member.display_name}
                  meta={[
                    member.email,
                    roleLabel(member.role),
                    t('adminJoined', {
                      when: formatDate(parseApiDate(member.created_at), i18n.language),
                    }),
                  ].join(' · ')}
                  trailing={
                    <div className="admin-member-actions">
                      <label className="field" style={{ margin: 0 }}>
                        <span className="visually-hidden">{t('adminChangeRole')}</span>
                        <select
                          className="input"
                          value={member.role === 'owner' ? 'admin' : member.role}
                          disabled={busy}
                          onChange={(e) =>
                            onRoleChange(member, e.target.value as 'admin' | 'parent')
                          }
                        >
                          {(roles.length
                            ? roles
                            : [
                                { name: 'admin', description: '' },
                                { name: 'parent', description: '' },
                              ]
                          ).map((role) => (
                            <option key={role.name} value={role.name}>
                              {roleLabel(role.name)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!isSelf && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="trash"
                          disabled={busy}
                          onClick={() => onRevokeMember(member)}
                        >
                          {t('adminRemove')}
                        </Button>
                      )}
                    </div>
                  }
                />
              )
            })}
          </List>
        )}
      </Section>

      <Section
        title={t('adminInvitesTitle')}
        icon="link"
        id="admin-invites"
        description={t('adminInvitesHint')}
        action={
          <ButtonLink to="/settings#invite" variant="secondary" size="sm" icon="userPlus">
            {t('createInviteLink')}
          </ButtonLink>
        }
      >
        {invites == null ? (
          <p className="setting-hint">{t('loading')}</p>
        ) : pendingInvites.length === 0 ? (
          <EmptyState icon="link" title={t('adminInvitesEmpty')} body={t('adminInvitesEmptyHint')} />
        ) : (
          <List>
            {pendingInvites.map((invite) => (
              <ListRow
                key={invite.id}
                icon="link"
                tone="brand"
                title={
                  invite.email_bound && invite.email
                    ? invite.email
                    : t('adminInviteOpenLink')
                }
                meta={t('adminInviteExpires', {
                  when: formatDate(parseApiDate(invite.expires_at), i18n.language),
                })}
                trailing={
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => onRevokeInvite(invite)}
                  >
                    {t('revoke')}
                  </Button>
                }
              />
            ))}
          </List>
        )}
      </Section>

      <Section title={t('tokensTitle')} icon="key" id="admin-tokens" description={t('tokensSettingsHint')}>
        <ButtonLink to="/tokens" variant="secondary" icon="key" iconEnd="chevronRight">
          {t('tokensManage')}
        </ButtonLink>
      </Section>
    </>
  )
}

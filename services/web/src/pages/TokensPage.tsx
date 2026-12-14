import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type ApiToken, type TokenRole } from '../api'
import { Button } from '../components/Button'
import { EmptyState, errorMessage, Notice } from '../components/Feedback'
import { TextField } from '../components/Field'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { Switch } from '../components/Switch'
import { useToast } from '../components/Toast'
import { formatDate, parseApiDate } from '../lib/format'

export function TokensPage() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [tokens, setTokens] = useState<ApiToken[] | null>(null)
  const [roles, setRoles] = useState<TokenRole[]>([])
  const [name, setName] = useState('')
  const [roleId, setRoleId] = useState('')
  const [includeRevoked, setIncludeRevoked] = useState(false)
  const [createdRaw, setCreatedRaw] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [tokenRows, roleRows] = await Promise.all([
      api.listTokens(includeRevoked),
      api.listAssignableRoles(),
    ])
    setTokens(tokenRows)
    setRoles(roleRows)
  }, [includeRevoked])

  useEffect(() => {
    void load().catch((err: unknown) => setError(errorMessage(err, t('tokensLoadFailed'))))
  }, [load, t])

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

  function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setCreatedRaw(null)
    void run(async () => {
      const created = await api.createToken({
        name: name.trim(),
        role_id: roleId === '' ? null : Number(roleId),
      })
      setName('')
      setRoleId('')
      setCreatedRaw(created.token)
      await load()
    })
  }

  function onRevoke(token: ApiToken) {
    if (!window.confirm(t('tokensRevokeBody', { name: token.name }))) return
    void run(async () => {
      await api.revokeToken(token.id)
      await load()
      toast({ message: t('tokensRevokedToast', { name: token.name }) })
    })
  }

  async function copySecret() {
    if (!createdRaw) return
    try {
      await navigator.clipboard.writeText(createdRaw)
      toast({ message: t('tokenCopied') })
    } catch {
      toast({ tone: 'error', message: t('copyFailed') })
    }
  }

  return (
    <>
      <PageHeader title={t('tokensTitle')} subtitle={t('tokensSubtitle')} backTo="/settings" />

      {error && <Notice tone="error">{error}</Notice>}

      {createdRaw && (
        <Notice tone="success">
          <p className="setting-title">{t('tokensRevealTitle')}</p>
          <p className="setting-hint">{t('tokensRevealHint')}</p>
          <div className="copy-field" style={{ marginTop: '0.75rem' }}>
            <input
              className="input"
              readOnly
              value={createdRaw}
              aria-label={t('tokensRevealTitle')}
              onFocus={(e) => e.target.select()}
            />
            <Button variant="primary" icon="copy" onClick={() => void copySecret()}>
              {t('copy')}
            </Button>
            <Button variant="ghost" icon="x" onClick={() => setCreatedRaw(null)}>
              {t('dismiss')}
            </Button>
          </div>
        </Notice>
      )}

      <Section title={t('tokensCreate')} icon="key" id="create-token">
        <form className="form" onSubmit={onCreate}>
          <TextField
            label={t('tokensName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('tokensNamePlaceholder')}
            required
            maxLength={120}
          />
          <label className="field">
            <span className="field-label">{t('tokensPermissions')}</span>
            <select className="input" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              <option value="">{t('tokensFullOption')}</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </label>
          <Button variant="primary" type="submit" icon="plus" busy={busy} disabled={!name.trim()}>
            {t('tokensCreate')}
          </Button>
        </form>
      </Section>

      <Section
        title={t('tokensListTitle')}
        icon="key"
        id="token-list"
        action={
          <div className="setting-row" style={{ gap: '0.5rem', margin: 0 }}>
            <span className="setting-hint">{t('tokensShowRevoked')}</span>
            <Switch
              checked={includeRevoked}
              label={t('tokensShowRevoked')}
              onChange={setIncludeRevoked}
            />
          </div>
        }
      >
        {tokens == null ? (
          <p className="setting-hint">{t('loading')}</p>
        ) : tokens.length === 0 ? (
          <EmptyState icon="key" title={t('tokensEmptyTitle')} body={t('tokensEmptyHint')} />
        ) : (
          <List>
            {tokens.map((token) => {
              const revoked = token.revoked_at != null
              return (
                <ListRow
                  key={token.id}
                  icon="key"
                  tone={revoked ? undefined : 'brand'}
                  title={token.name}
                  meta={[
                    token.role_name
                      ? t('tokensRole', { name: token.role_name })
                      : t('tokensFullPermissions'),
                    t('tokensCreated', {
                      when: formatDate(parseApiDate(token.created_at), i18n.language),
                    }),
                    token.last_used_at
                      ? t('tokensLastUsed', {
                          when: formatDate(parseApiDate(token.last_used_at), i18n.language),
                        })
                      : t('tokensNeverUsed'),
                  ].join(' · ')}
                  trailing={
                    revoked ? (
                      <span className="tag">{t('tokensRevoked')}</span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => onRevoke(token)}
                      >
                        {t('revoke')}
                      </Button>
                    )
                  }
                />
              )
            })}
          </List>
        )}
      </Section>
    </>
  )
}

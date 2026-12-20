import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Badge } from './Badge'
import { Button } from './Button'
import { CopyField } from './CopyField'
import { EmptyState, errorMessage, LoadingState, Notice } from './Feedback'
import { SelectField, TextField } from './Field'
import { List, ListRow } from './List'
import { Section } from './Section'
import { useToast } from './Toast'
import { formatDate, parseApiDate } from '../lib/format'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import './AlbumSharePanel.css'

export type ShareLinkRow = {
  id: number
  name: string
  token_prefix: string
  expires_at: string | null
  revoked_at: string | null
  active: boolean
}

export type ShareLinkCreated = ShareLinkRow & {
  share_path: string
}

export type ShareLinkLang = 'en' | 'he' | ''

export type ShareLinkCopy = {
  title: string
  hint: string
  revealHint: string
  emptyHint: string
}

type Props = {
  open: boolean
  onClose: () => void
  copy: ShareLinkCopy
  list: () => Promise<ShareLinkRow[]>
  create: (body: {
    name: string
    expires_at: string | null
    lang?: 'en' | 'he'
  }) => Promise<ShareLinkCreated>
  revoke: (shareId: number) => Promise<unknown>
}

function absoluteShareUrl(sharePath: string): string {
  if (typeof window === 'undefined') return sharePath
  return `${window.location.origin}${sharePath}`
}

function shareStatus(share: ShareLinkRow): 'active' | 'expired' | 'revoked' {
  if (share.revoked_at) return 'revoked'
  if (!share.active) return 'expired'
  return 'active'
}

export function ShareLinkPanel({ open, onClose, copy, list, create, revoke }: Props) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const panelRef = useRef<HTMLDivElement>(null)
  const [shares, setShares] = useState<ShareLinkRow[] | null>(null)
  const [name, setName] = useState('')
  const [expiresLocal, setExpiresLocal] = useState('')
  const [lang, setLang] = useState<ShareLinkLang>('')
  const [createdUrl, setCreatedUrl] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const load = useCallback(async () => {
    setShares(await list())
  }, [list])

  useEffect(() => {
    if (!open) return
    setError('')
    setCreatedUrl(null)
    setShares(null)
    void load().catch((err: unknown) => setError(errorMessage(err, t('albumShareLoadFailed'))))
  }, [load, open, t])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLButtonElement>('.album-share-dialog-close')?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (confirmOpen) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, confirmOpen])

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
    setCreatedUrl(null)
    void run(async () => {
      const expires_at = expiresLocal.trim() ? new Date(expiresLocal).toISOString() : null
      const created = await create({
        name: name.trim(),
        expires_at,
        ...(lang ? { lang } : {}),
      })
      setName('')
      setExpiresLocal('')
      setLang('')
      setCreatedUrl(absoluteShareUrl(created.share_path))
      await load()
      toast({ message: t('albumShareCreatedToast'), tone: 'success' })
    })
  }

  function onRevoke(share: ShareLinkRow) {
    void (async () => {
      setConfirmOpen(true)
      const ok = await confirm({
        title: t('albumShareRevokeTitle'),
        message: t('albumShareRevokeBody', { name: share.name }),
        confirmLabel: t('revoke'),
        danger: true,
      })
      setConfirmOpen(false)
      if (!ok) return
      await run(async () => {
        await revoke(share.id)
        await load()
        toast({ message: t('albumShareRevokedToast', { name: share.name }) })
      })
    })()
  }

  if (!open) return null

  return createPortal(
    <>
      {confirmDialog}
      <div
        className="album-share-dialog"
        role="presentation"
        onClick={() => {
          if (!confirmOpen) onClose()
        }}
      >
        <div
          ref={panelRef}
          className="album-share-dialog-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="album-share-title"
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <Section
            title={copy.title}
            icon="link"
            id="album-share"
            action={
              <Button
                type="button"
                variant="ghost"
                icon="x"
                iconOnly
                className="album-share-dialog-close"
                aria-label={t('close')}
                onClick={onClose}
              />
            }
          >
            <p className="album-share-hint">{copy.hint}</p>
            {error && <Notice tone="error">{error}</Notice>}

            {createdUrl && (
              <Notice tone="success" title={t('albumShareRevealTitle')}>
                <p>{copy.revealHint}</p>
                <CopyField
                  value={createdUrl}
                  label={t('albumShareRevealTitle')}
                  copiedMessage={t('albumShareCopied')}
                >
                  <Button variant="ghost" icon="x" onClick={() => setCreatedUrl(null)}>
                    {t('dismiss')}
                  </Button>
                </CopyField>
              </Notice>
            )}

            <form className="form album-share-form" onSubmit={onCreate}>
              <TextField
                label={t('albumShareName')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('albumShareNamePlaceholder')}
                required
                maxLength={120}
              />
              <TextField
                label={t('albumShareExpires')}
                type="datetime-local"
                value={expiresLocal}
                onChange={(e) => setExpiresLocal(e.target.value)}
                hint={t('albumShareExpiresHint')}
              />
              <SelectField
                label={t('shareLinkLanguage')}
                value={lang}
                onChange={(e) => setLang(e.target.value as ShareLinkLang)}
                hint={t('shareLinkLanguageHint')}
              >
                <option value="">{t('shareLinkLanguageViewer')}</option>
                <option value="en">{t('shareLinkLanguageEn')}</option>
                <option value="he">{t('shareLinkLanguageHe')}</option>
              </SelectField>
              <Button variant="primary" type="submit" icon="link" busy={busy} disabled={!name.trim()}>
                {t('albumShareCreate')}
              </Button>
            </form>

            {shares == null ? (
              <LoadingState />
            ) : shares.length === 0 ? (
              <EmptyState icon="link" title={t('albumShareEmptyListTitle')} body={copy.emptyHint} />
            ) : (
              <List>
                {shares.map((share) => {
                  const status = shareStatus(share)
                  const expiresLabel = share.expires_at
                    ? formatDate(parseApiDate(share.expires_at), i18n.language)
                    : t('albumShareNoExpiry')
                  return (
                    <ListRow
                      key={share.id}
                      title={share.name}
                      meta={`${t('albumSharePrefix', { prefix: share.token_prefix })} · ${expiresLabel}`}
                      trailing={
                        <div className="album-share-row-actions">
                          <Badge variant="tag" tone={status === 'active' ? 'brand' : undefined}>
                            {t(`albumShareStatus_${status}`)}
                          </Badge>
                          {status === 'active' && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => onRevoke(share)}
                              disabled={busy}
                            >
                              {t('revoke')}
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
        </div>
      </div>
    </>,
    document.body,
  )
}

import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from './Badge'
import { Button } from './Button'
import { TextField } from './Field'
import './CoparentInviteForm.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Props = {
  /** Resolves true once the invite exists; email null mints a link-only invite. */
  onCreate: (email: string | null) => Promise<boolean>
}

export function CoparentInviteForm({ onCreate }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<'email' | 'link' | null>(null)
  const trimmed = email.trim()
  const valid = EMAIL_PATTERN.test(trimmed)

  async function create(kind: 'email' | 'link') {
    setBusy(kind)
    try {
      if (await onCreate(kind === 'email' ? trimmed : null)) setEmail('')
    } finally {
      setBusy(null)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (valid && !busy) void create('email')
  }

  return (
    <div className="coparent-invite">
      <form className="coparent-invite-email" aria-labelledby={titleId} onSubmit={submit}>
        <div className="coparent-invite-head">
          <span id={titleId} className="coparent-invite-title">
            {t('coparentInviteByEmail')}
          </span>
          <Badge variant="tag" tone="brand">
            {t('coparentInviteRecommended')}
          </Badge>
        </div>
        <p className="coparent-invite-why">{t('coparentInviteEmailWhy')}</p>
        <TextField
          label={t('coparentInviteEmail')}
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="partner@example.com"
        />
        <Button
          variant="primary"
          type="submit"
          icon="mail"
          busy={busy === 'email'}
          disabled={!valid || busy !== null}
        >
          {t('coparentInviteSendEmail')}
        </Button>
      </form>
      <p className="coparent-invite-or">
        <span>{t('coparentInviteOr')}</span>
      </p>
      <div className="coparent-invite-link">
        <Button
          variant="secondary"
          icon="link"
          busy={busy === 'link'}
          disabled={busy !== null}
          onClick={() => void create('link')}
        >
          {t('coparentInviteLinkInstead')}
        </Button>
        <p className="coparent-invite-note">{t('coparentInviteLinkNote')}</p>
      </div>
    </div>
  )
}

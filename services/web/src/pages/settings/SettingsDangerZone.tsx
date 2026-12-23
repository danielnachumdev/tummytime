import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { apiErrorMessage, Notice } from '../../components/Feedback'
import { OtpInput } from '../../components/OtpInput'
import { Section } from '../../components/Section'
import '../../components/ConfirmDialog.css'

type Props = {
  familyName: string | null | undefined
}

export function SettingsDangerZone({ familyName }: Props) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const name = familyName?.trim() ?? ''
  const matches = Boolean(name) && typed.trim() === name

  function close() {
    if (busy) return
    setOpen(false)
    setTyped('')
    setCode('')
    setNeedsCode(false)
    setError('')
  }

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const field = panelRef.current?.querySelector<HTMLInputElement>('input:not([readonly])')
    ;(field ?? panelRef.current)?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy])

  async function finishDelete(confirmName: string, deleteCode?: string) {
    await api.deleteFamilyData(confirmName, deleteCode)
    setUser(null)
    navigate('/login', { replace: true })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!matches) return
    setBusy(true)
    setError('')
    try {
      if (!needsCode) {
        const issued = await api.requestFamilyDeleteCode(typed.trim())
        if (issued.required) {
          setNeedsCode(true)
          setBusy(false)
          return
        }
        await finishDelete(typed.trim())
        return
      }
      await finishDelete(typed.trim(), code.trim())
    } catch (err) {
      setError(apiErrorMessage(err, t))
      setBusy(false)
    }
  }

  async function resend() {
    if (!matches) return
    setBusy(true)
    setError('')
    try {
      await api.requestFamilyDeleteCode(typed.trim())
    } catch (err) {
      setError(apiErrorMessage(err, t))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      id="danger-zone"
      className="settings-danger"
      title={t('dangerZone')}
      icon="trash"
      description={t('familyDeleteBody')}
    >
      <h3 className="settings-danger-title">{t('familyDeleteTitle')}</h3>
      <Button variant="danger" icon="trash" onClick={() => setOpen(true)}>
        {t('familyDeleteOpen')}
      </Button>
      {open &&
        createPortal(
          <div className="confirm-dialog" role="presentation" onClick={close}>
            <div
              ref={panelRef}
              className="confirm-dialog-panel settings-danger-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id={titleId} className="confirm-dialog-title">
                {t('familyDeleteDialogTitle')}
              </h2>
              <p className="confirm-dialog-message">
                {needsCode ? t('familyDeleteCodeBody') : t('familyDeleteDialogBody', { name })}
              </p>
              {error && <Notice tone="error">{error}</Notice>}
              <form className="form" onSubmit={(e) => void submit(e)}>
                <TextField
                  label={t('familyDeleteType', { name })}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  autoFocus={!needsCode}
                  readOnly={needsCode}
                />
                {needsCode && (
                  <OtpInput
                    label={t('familyDeleteCode')}
                    value={code}
                    onChange={(value) => {
                      setCode(value)
                      if (error) setError('')
                    }}
                    invalid={Boolean(error)}
                    readOnly={busy}
                    autoFocus
                    required
                  />
                )}
                <div className="confirm-dialog-actions">
                  <Button variant="secondary" type="button" onClick={close} disabled={busy}>
                    {t('cancel')}
                  </Button>
                  {needsCode && (
                    <Button
                      variant="secondary"
                      type="button"
                      disabled={busy}
                      onClick={() => void resend()}
                    >
                      {t('familyDeleteResend')}
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    type="submit"
                    icon="trash"
                    disabled={!matches || (needsCode && code.trim().length !== 6)}
                    busy={busy}
                  >
                    {t('familyDeleteConfirm')}
                  </Button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </Section>
  )
}

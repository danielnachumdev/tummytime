import { useId, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { errorMessage, Notice } from '../../components/Feedback'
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const name = familyName?.trim() ?? ''
  const matches = Boolean(name) && typed.trim() === name

  function close() {
    if (busy) return
    setOpen(false)
    setTyped('')
    setError('')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!matches) return
    setBusy(true)
    setError('')
    try {
      await api.deleteFamilyData(typed.trim())
      setUser(null)
      navigate('/login', { replace: true })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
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
              className="confirm-dialog-panel settings-danger-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id={titleId} className="confirm-dialog-title">
                {t('familyDeleteDialogTitle')}
              </h2>
              <p className="confirm-dialog-message">{t('familyDeleteDialogBody', { name })}</p>
              {error && <Notice tone="error">{error}</Notice>}
              <form className="form" onSubmit={(e) => void submit(e)}>
                <TextField
                  label={t('familyDeleteType', { name })}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                  autoFocus
                />
                <div className="confirm-dialog-actions">
                  <Button variant="secondary" type="button" onClick={close} disabled={busy}>
                    {t('cancel')}
                  </Button>
                  <Button
                    variant="danger"
                    type="submit"
                    icon="trash"
                    disabled={!matches}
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

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { useToast } from './Toast'
/* Reuse Field input chrome (.input) — shared Field primitive, not a style dump. */
import './Field.css'
import './CopyField.css'

type Props = {
  value: string
  label: string
  /** Toast shown after a successful copy. */
  copiedMessage: string
  /** Extra actions after Copy (e.g. Dismiss). */
  children?: ReactNode
}

/** Read-only LTR value with a one-tap Copy button (invite links, API secrets). */
export function CopyField({ value, label, copiedMessage, children }: Props) {
  const { t } = useTranslation()
  const toast = useToast()

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast({ message: copiedMessage })
    } catch {
      toast({ tone: 'error', message: t('copyFailed') })
    }
  }

  return (
    <div className="copy-field">
      <input
        className="input copy-field-input"
        readOnly
        value={value}
        aria-label={label}
        dir="ltr"
        onFocus={(e) => e.target.select()}
      />
      <div className="copy-field-actions">
        <Button variant="primary" icon="copy" onClick={() => void copy()}>
          {t('copy')}
        </Button>
        {children}
      </div>
    </div>
  )
}

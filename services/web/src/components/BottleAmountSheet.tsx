import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  bottleAmountReady,
  bottleStepSizes,
  defaultBottleStep,
  parseBottleAmount,
  stepBottleAmount,
} from '../lib/bottleAmount'
import { Button } from './Button'
import { Icon } from './Icon'
import './BottleAmountSheet.css'

type Props = {
  initialAmount: string
  unit: string
  busy?: boolean
  onClose: () => void
  onSave: (amount: number, unit: string) => Promise<void> | void
}

function focusable(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )].filter((el) => el.getClientRects().length > 0)
}

export function BottleAmountSheet({ initialAmount, unit, busy = false, onClose, onSave }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const amountId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const sizes = bottleStepSizes(unit)
  const [amount, setAmount] = useState(initialAmount)
  const [step, setStep] = useState(() => defaultBottleStep(unit))
  const ready = bottleAmountReady(amount)

  useEffect(() => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLInputElement>('input')?.focus()
    return () => {
      document.body.style.overflow = prevOverflow
      previousFocus.current?.focus()
    }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const items = focusable(panelRef.current)
      if (items.length === 0) {
        e.preventDefault()
        panelRef.current.focus()
        return
      }
      const first = items[0]!
      const last = items[items.length - 1]!
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function save() {
    const value = parseBottleAmount(amount)
    if (value == null || value <= 0 || busy) return
    await onSave(value, unit)
  }

  return createPortal(
    <div className="bottle-sheet" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="bottle-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bottle-sheet-head">
          <h2 id={titleId}>{t('bottleAmountTitle')}</h2>
          <Button variant="ghost" size="sm" icon="x" iconOnly aria-label={t('close')} onClick={onClose} />
        </div>
        <div className="bottle-amount">
          <label className="bottle-amount-label" htmlFor={amountId}>
            {t('amount')}
          </label>
          <div className="bottle-amount-stepper">
            <button
              type="button"
              className="bottle-amount-step"
              aria-label={t('bottleSubtract', { n: step, unit })}
              onClick={() => setAmount((current) => stepBottleAmount(current, -step, unit))}
            >
              <Icon name="minus" size={18} />
            </button>
            <div className="bottle-amount-value">
              <input
                id={amountId}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-required="true"
              />
              <span>
                <bdi dir="ltr">{unit}</bdi>
              </span>
            </div>
            <button
              type="button"
              className="bottle-amount-step"
              aria-label={t('bottleAdd', { n: step, unit })}
              onClick={() => setAmount((current) => stepBottleAmount(current, step, unit))}
            >
              <Icon name="plus" size={18} />
            </button>
          </div>
          <div className="bottle-amount-sizes" role="group" aria-label={t('bottleStepSize')}>
            {sizes.map((size) => (
              <button
                key={size}
                type="button"
                className={size === step ? 'bottle-amount-size is-active' : 'bottle-amount-size'}
                aria-pressed={size === step}
                aria-label={t('bottleStep', { n: size, unit })}
                onClick={() => setStep(size)}
              >
                <bdi dir="ltr">{size}</bdi>
                <span>{unit}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="bottle-sheet-actions">
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="button" variant="primary" disabled={!ready || busy} busy={busy} onClick={() => void save()}>
            {t('save')}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

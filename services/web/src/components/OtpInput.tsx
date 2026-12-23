import {
  useId,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type SyntheticEvent,
} from 'react'
import './Field.css'
import './OtpInput.css'

type OtpInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type' | 'maxLength' | 'minLength' | 'pattern' | 'size'
> & {
  label: ReactNode
  hint?: ReactNode
  value: string
  onChange: (value: string) => void
  onComplete?: (value: string) => void
  length?: number
  invalid?: boolean
}

function digitsOnly(raw: string, length: number) {
  return raw.replace(/\D/g, '').slice(0, length)
}

function pinCaret(e: SyntheticEvent<HTMLInputElement>) {
  const el = e.currentTarget
  const end = el.value.length
  const selectsAll = el.selectionStart === 0 && el.selectionEnd === end && end > 0
  if (selectsAll) return
  if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end)
}

export function OtpInput({
  label,
  hint,
  value,
  onChange,
  onComplete,
  length = 6,
  invalid = false,
  id,
  className,
  disabled,
  readOnly,
  onFocus,
  onBlur,
  ...rest
}: OtpInputProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const hintId = `${fieldId}-hint`
  const [focused, setFocused] = useState(false)

  function update(raw: string) {
    const next = digitsOnly(raw, length)
    if (next === value) return
    onChange(next)
    if (next.length === length && value.length < length) onComplete?.(next)
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = digitsOnly(e.clipboardData.getData('text'), length)
    e.preventDefault()
    if (!pasted) return
    const el = e.currentTarget
    const selectsAll = el.selectionStart === 0 && el.selectionEnd === el.value.length
    update(pasted.length >= length || selectsAll ? pasted : value + pasted)
  }

  const active = Math.min(value.length, length - 1)
  const rowClass = [
    'otp',
    focused && 'otp--focused',
    invalid && 'otp--invalid',
    (disabled || readOnly) && 'otp--locked',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={className ? `field otp-field ${className}` : 'field otp-field'}>
      <label className="field-label" htmlFor={fieldId}>
        {label}
      </label>
      {hint != null && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      <div className={rowClass} dir="ltr" style={{ '--otp-length': length } as CSSProperties}>
        <input
          id={fieldId}
          className="otp-input"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern={`[0-9]{${length}}`}
          maxLength={length}
          spellCheck={false}
          dir="ltr"
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={invalid || undefined}
          aria-describedby={hint != null ? hintId : undefined}
          onChange={(e) => update(e.target.value)}
          onPaste={onPaste}
          onSelect={pinCaret}
          onFocus={(e) => {
            setFocused(true)
            pinCaret(e)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            onBlur?.(e)
          }}
          {...rest}
        />
        <div className="otp-slots" aria-hidden="true">
          {Array.from({ length }, (_, i) => {
            const char = value[i]
            const isActive = focused && i === active
            return (
              <span
                key={i}
                className="otp-slot"
                data-filled={char ? '' : undefined}
                data-active={isActive ? '' : undefined}
              >
                {char}
                {isActive && !char && <span className="otp-caret" />}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}

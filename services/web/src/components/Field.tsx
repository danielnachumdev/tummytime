import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Icon } from './Icon'
import { Select } from './Select'
import './Field.css'

type FieldShellProps = {
  id: string
  label: ReactNode
  hint?: ReactNode
  className?: string
  children: ReactNode
}

function FieldShell({ id, label, hint, className, children }: FieldShellProps) {
  return (
    <div className={className ? `field ${className}` : 'field'}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint != null && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: ReactNode
  hint?: ReactNode
  fieldClassName?: string
}

export function TextField({ label, hint, fieldClassName, id, readOnly, ...rest }: TextFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const input = (
    <input
      id={fieldId}
      className={readOnly ? 'input input--readonly' : 'input'}
      aria-describedby={hint != null ? `${fieldId}-hint` : undefined}
      readOnly={readOnly}
      aria-readonly={readOnly || undefined}
      {...rest}
    />
  )
  return (
    <FieldShell id={fieldId} label={label} hint={hint} className={fieldClassName}>
      {readOnly ? (
        <div className="input-locked">
          {input}
          <Icon name="lock" size={18} className="input-locked-icon" />
        </div>
      ) : (
        input
      )}
    </FieldShell>
  )
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode
  hint?: ReactNode
  fieldClassName?: string
}

export function SelectField({ label, hint, fieldClassName, id, children, ...rest }: SelectFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldShell id={fieldId} label={label} hint={hint} className={fieldClassName}>
      <Select
        id={fieldId}
        aria-describedby={hint != null ? `${fieldId}-hint` : undefined}
        {...rest}
      >
        {children}
      </Select>
    </FieldShell>
  )
}

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode
  hint?: ReactNode
  fieldClassName?: string
}

export function TextAreaField({ label, hint, fieldClassName, id, ...rest }: TextAreaFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldShell id={fieldId} label={label} hint={hint} className={fieldClassName}>
      <textarea id={fieldId} className="input textarea" {...rest} />
    </FieldShell>
  )
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="field-row">{children}</div>
}

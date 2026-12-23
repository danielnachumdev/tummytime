import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'
import { Select } from './Select'
import './Field.css'

const RequiredMarkContext = createContext(true)

/** Wrap a form whose fields are all required: the asterisk would be noise there.
    Controls keep `required` / `aria-required`. */
export function AllRequiredFields({ children }: { children: ReactNode }) {
  return <RequiredMarkContext.Provider value={false}>{children}</RequiredMarkContext.Provider>
}

type FieldLabelProps = {
  as?: 'label' | 'span' | 'legend'
  htmlFor?: string
  id?: string
  /** Shows a decorative asterisk; the control itself carries `required` / `aria-required`. */
  required?: boolean
  /** Appends a muted "(optional)" after the label text. */
  optional?: boolean
  children: ReactNode
}

export function FieldLabel({
  as: Tag = 'label',
  required,
  optional,
  children,
  ...rest
}: FieldLabelProps) {
  const { t } = useTranslation()
  const markRequired = useContext(RequiredMarkContext) && required
  return (
    <Tag className={markRequired ? 'field-label field-label--required' : 'field-label'} {...rest}>
      {children}
      {optional && (
        <>
          {' '}
          <span className="field-optional">{t('fieldOptional')}</span>
        </>
      )}
    </Tag>
  )
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p className="field-error" id={id}>
      <Icon name="alert" size={16} className="field-error-icon" />
      <span>{children}</span>
    </p>
  )
}

type FieldMarking = {
  label: ReactNode
  hint?: ReactNode
  /** Inline validation message shown under the control. */
  error?: ReactNode
  optional?: boolean
  fieldClassName?: string
}

type FieldShellProps = Omit<FieldMarking, 'fieldClassName'> & {
  id: string
  required?: boolean
  className?: string
  children: ReactNode
}

function FieldShell({ id, label, hint, error, required, optional, className, children }: FieldShellProps) {
  return (
    <div className={className ? `field ${className}` : 'field'}>
      <FieldLabel htmlFor={id} required={required} optional={optional}>
        {label}
      </FieldLabel>
      {children}
      {hint != null && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error != null && error !== false && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  )
}

function controlAria(id: string, hint: ReactNode, error: ReactNode, required: boolean | undefined) {
  const hasError = error != null && error !== false
  const describedBy = [hint != null && `${id}-hint`, hasError && `${id}-error`].filter(Boolean).join(' ')
  return {
    'aria-describedby': describedBy || undefined,
    'aria-invalid': hasError || undefined,
    'aria-required': required || undefined,
  }
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> &
  FieldMarking & { ref?: Ref<HTMLInputElement> }

export function TextField({
  label,
  hint,
  error,
  optional,
  fieldClassName,
  id,
  readOnly,
  required,
  ...rest
}: TextFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const input = (
    <input
      id={fieldId}
      className={readOnly ? 'input input--readonly' : 'input'}
      {...controlAria(fieldId, hint, error, required)}
      readOnly={readOnly}
      aria-readonly={readOnly || undefined}
      required={required}
      {...rest}
    />
  )
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={fieldClassName}
    >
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

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & FieldMarking

export function SelectField({
  label,
  hint,
  error,
  optional,
  fieldClassName,
  id,
  required,
  children,
  ...rest
}: SelectFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={fieldClassName}
    >
      <Select id={fieldId} {...controlAria(fieldId, hint, error, required)} required={required} {...rest}>
        {children}
      </Select>
    </FieldShell>
  )
}

type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & FieldMarking

export function TextAreaField({
  label,
  hint,
  error,
  optional,
  fieldClassName,
  id,
  required,
  ...rest
}: TextAreaFieldProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={fieldClassName}
    >
      <textarea
        id={fieldId}
        className="input textarea"
        {...controlAria(fieldId, hint, error, required)}
        required={required}
        {...rest}
      />
    </FieldShell>
  )
}

export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="field-row">{children}</div>
}

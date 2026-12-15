import './Switch.css'

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}

export function Switch({ checked, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={checked ? 'switch on' : 'switch'}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-thumb" />
    </button>
  )
}

/** Switch with its label rendered as visible, tappable text before it. */
export function LabeledSwitch(props: Props) {
  return (
    <label className="switch-field">
      <span className="switch-field-label">{props.label}</span>
      <Switch {...props} />
    </label>
  )
}

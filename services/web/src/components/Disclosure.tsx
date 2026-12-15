import { useId, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './Disclosure.css'

type Props = {
  label: ReactNode
  icon?: IconName
  defaultOpen?: boolean
  children: ReactNode
}

export function Disclosure({ label, icon = 'plus', defaultOpen = false, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  const bodyId = useId()
  return (
    <div className={open ? 'disclosure open' : 'disclosure'}>
      <button
        type="button"
        className="disclosure-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="disclosure-icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="disclosure-label">{label}</span>
        <Icon name="chevronDown" size={18} className="disclosure-chevron" />
      </button>
      {open && (
        <div className="disclosure-body" id={bodyId}>
          {children}
        </div>
      )}
    </div>
  )
}

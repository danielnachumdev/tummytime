import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import './Disclosure.css'

type Props = {
  label: ReactNode
  /** Optional secondary status on the toggle (dashboard summary). */
  meta?: ReactNode
  icon?: IconName
  defaultOpen?: boolean
  /** Controlled open state; when set, `defaultOpen` is ignored. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  id?: string
  children: ReactNode
}

export function Disclosure({
  label,
  meta,
  icon = 'plus',
  defaultOpen = false,
  open: openControlled,
  onOpenChange,
  id,
  children,
}: Props) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const controlled = openControlled != null
  const open = controlled ? openControlled : uncontrolledOpen
  const bodyId = useId()

  function setOpen(next: boolean) {
    if (!controlled) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  return (
    <div className={open ? 'disclosure open' : 'disclosure'} id={id}>
      <button
        type="button"
        className="disclosure-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen(!open)}
      >
        <span className="disclosure-icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="disclosure-text">
          <span className="disclosure-label">{label}</span>
          {meta != null && <span className="disclosure-meta">{meta}</span>}
        </span>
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

type LinkProps = {
  to: string
  label: ReactNode
  meta?: ReactNode
  icon?: IconName
}

export function DisclosureLink({ to, label, meta, icon = 'plus' }: LinkProps) {
  return (
    <Link to={to} className="disclosure disclosure-toggle disclosure-link">
      <span className="disclosure-icon">
        <Icon name={icon} size={18} />
      </span>
      <span className="disclosure-text">
        <span className="disclosure-label">{label}</span>
        {meta != null && <span className="disclosure-meta">{meta}</span>}
      </span>
      <Icon name="chevronRight" size={18} className="disclosure-chevron" />
    </Link>
  )
}

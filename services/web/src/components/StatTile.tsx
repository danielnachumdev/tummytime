import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './StatTile.css'

type Props = {
  label: ReactNode
  value: ReactNode
  meta?: ReactNode
  icon?: IconName
  tone?: string
  /** Headline totals get a larger figure. */
  emphasis?: boolean
}

export function StatTile({ label, value, meta, icon, tone, emphasis }: Props) {
  return (
    <div className={emphasis ? 'stat stat-emphasis' : 'stat'} data-tone={tone}>
      <span className="stat-label">
        {icon && <Icon name={icon} size={16} />}
        {label}
      </span>
      <span className="stat-value">{value}</span>
      {meta != null && <span className="stat-meta">{meta}</span>}
    </div>
  )
}

export function StatGrid({ children, compact }: { children: ReactNode; compact?: boolean }) {
  return <div className={compact ? 'stat-grid stat-grid-compact' : 'stat-grid'}>{children}</div>
}

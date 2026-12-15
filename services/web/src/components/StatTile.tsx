import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './StatTile.css'

type Props = {
  label: ReactNode
  value: ReactNode
  meta?: ReactNode
  icon?: IconName
  tone?: string
}

export function StatTile({ label, value, meta, icon, tone }: Props) {
  return (
    <div className="stat" data-tone={tone}>
      <span className="stat-label">
        {icon && <Icon name={icon} size={16} />}
        {label}
      </span>
      <span className="stat-value">{value}</span>
      {meta != null && <span className="stat-meta">{meta}</span>}
    </div>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="stat-grid">{children}</div>
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import './List.css'

export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="list" aria-label={label}>
      {children}
    </ul>
  )
}

type ListRowProps = {
  title: ReactNode
  meta?: ReactNode
  icon?: IconName
  /** Accessible name for the row icon when it conveys source or status. */
  iconLabel?: string
  leading?: ReactNode
  tone?: string
  trailing?: ReactNode
  to?: string
  children?: ReactNode
  /** Optional panel rendered under the row (e.g. inline edit form). */
  below?: ReactNode
}

export function ListRow({
  title,
  meta,
  icon,
  iconLabel,
  leading,
  tone,
  trailing,
  to,
  children,
  below,
}: ListRowProps) {
  const body = (
    <>
      {leading ??
        (icon && (
          <span
            className="list-icon"
            data-tone={tone}
            title={iconLabel}
            aria-label={iconLabel}
            role={iconLabel ? 'img' : undefined}
          >
            <Icon name={icon} size={18} />
          </span>
        ))}
      <span className="list-text">
        <span className="list-title">{title}</span>
        {meta != null && <span className="list-meta">{meta}</span>}
        {children}
      </span>
    </>
  )
  return (
    <li className={below != null ? 'list-row has-below' : 'list-row'}>
      {to ? (
        <Link to={to} className="list-main list-link">
          {body}
          {!trailing && <Icon name="chevronRight" size={16} className="list-chevron" />}
        </Link>
      ) : (
        <div className="list-main">{body}</div>
      )}
      {trailing && <div className="list-trailing">{trailing}</div>}
      {below != null && <div className="list-row-below">{below}</div>}
    </li>
  )
}

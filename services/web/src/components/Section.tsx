import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './Section.css'

type Props = {
  title: ReactNode
  icon?: IconName
  description?: ReactNode
  action?: ReactNode
  id?: string
  variant?: 'plain' | 'raised'
  className?: string
  children: ReactNode
}

export function Section({
  title,
  icon,
  description,
  action,
  id,
  variant = 'plain',
  className,
  children,
}: Props) {
  const root = ['section', `section-${variant}`, className].filter(Boolean).join(' ')
  return (
    <section className={root} id={id} aria-labelledby={id ? `${id}-title` : undefined}>
      <header className="section-header">
        <div className="section-heading">
          <h2 id={id ? `${id}-title` : undefined}>
            {icon && <Icon name={icon} size={18} />}
            {title}
          </h2>
          {description != null && <p className="section-description">{description}</p>}
        </div>
        {action && <div className="section-action">{action}</div>}
      </header>
      {children}
    </section>
  )
}

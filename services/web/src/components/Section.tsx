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
  /** Nested sections (cards inside a section) use h3. */
  headingLevel?: 2 | 3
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
  headingLevel = 2,
  className,
  children,
}: Props) {
  const root = ['section', `section-${variant}`, className].filter(Boolean).join(' ')
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <section className={root} id={id} aria-labelledby={id ? `${id}-title` : undefined}>
      <header className="section-header">
        <div className="section-heading">
          <Heading id={id ? `${id}-title` : undefined}>
            {icon && <Icon name={icon} size={headingLevel === 3 ? 16 : 18} />}
            {title}
          </Heading>
          {description != null && <p className="section-description">{description}</p>}
        </div>
        {action && <div className="section-action">{action}</div>}
      </header>
      {children}
    </section>
  )
}

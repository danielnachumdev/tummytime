import type { CSSProperties, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './CarouselCard.css'

export type CarouselCardTone = 'tip' | 'notice' | 'celebration'

export type CarouselCardColors = {
  accent?: string
  background?: string
  foreground?: string
  title?: string
  muted?: string
  iconBackground?: string
  iconForeground?: string
}

export type CarouselCardProps = {
  kicker?: ReactNode
  title?: ReactNode
  body?: ReactNode
  children?: ReactNode
  actions?: ReactNode
  icon?: IconName
  tone?: CarouselCardTone
  colors?: CarouselCardColors
  className?: string
}

const COLOR_VARS: Record<keyof CarouselCardColors, string> = {
  accent: '--carousel-card-accent',
  background: '--carousel-card-bg',
  foreground: '--carousel-card-fg',
  title: '--carousel-card-title',
  muted: '--carousel-card-muted',
  iconBackground: '--carousel-card-icon-bg',
  iconForeground: '--carousel-card-icon-fg',
}

function colorStyle(colors?: CarouselCardColors): CSSProperties | undefined {
  if (!colors) return undefined
  const style: Record<string, string> = {}
  for (const key of Object.keys(COLOR_VARS) as (keyof CarouselCardColors)[]) {
    const value = colors[key]
    if (value) style[COLOR_VARS[key]] = value
  }
  return Object.keys(style).length > 0 ? (style as CSSProperties) : undefined
}

/** Shared Home carousel chrome based on the daily-tip card look. */
export function CarouselCard({
  kicker,
  title,
  body,
  children,
  actions,
  icon,
  tone = 'tip',
  colors,
  className,
}: CarouselCardProps) {
  const classes = ['carousel-card', `carousel-card-${tone}`, className].filter(Boolean).join(' ')
  return (
    <article className={classes} style={colorStyle(colors)}>
      {icon ? (
        <span className="carousel-card-icon" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      ) : null}
      <div className="carousel-card-content">
        {kicker != null && kicker !== '' && <p className="carousel-card-kicker">{kicker}</p>}
        {title != null && title !== '' && <h3 className="carousel-card-title">{title}</h3>}
        {body != null && body !== '' && <p className="carousel-card-body">{body}</p>}
        {children}
        {actions != null && <div className="carousel-card-actions form-actions">{actions}</div>}
      </div>
    </article>
  )
}

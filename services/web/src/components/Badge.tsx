import type { ReactNode } from 'react'
import './Badge.css'

type Props = {
  children: ReactNode
  /** `count` is a compact numeric bubble; `tag` is a short status label. */
  variant?: 'count' | 'tag'
  /** Tints with a care/brand tone (`data-tone`); neutral when omitted. */
  tone?: string
  /** Hide from assistive tech when the surrounding label already conveys it. */
  decorative?: boolean
}

export function Badge({ children, variant = 'count', tone, decorative }: Props) {
  return (
    <span className={`badge badge-${variant}`} data-tone={tone} aria-hidden={decorative || undefined}>
      {children}
    </span>
  )
}

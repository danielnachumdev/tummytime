import type { ReactNode } from 'react'
import { Icon } from './Icon'
import './DirectionalRange.css'

/** Start and end values with an arrow that follows RTL row direction. */
export function DirectionalRange({
  start,
  end,
  className,
}: {
  start: ReactNode
  end: ReactNode
  className?: string
}) {
  return (
    <span className={['directional-range', className].filter(Boolean).join(' ')}>
      <span>{start}</span>
      <span className="directional-range-arrow" aria-hidden="true">
        <Icon name="arrowRight" />
      </span>
      <span>{end}</span>
    </span>
  )
}

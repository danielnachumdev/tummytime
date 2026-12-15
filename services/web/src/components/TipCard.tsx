import type { ReactNode } from 'react'
import type { Tip } from '../api'
import { Icon } from './Icon'
import './TipCard.css'

export function TipCard({ tip, label }: { tip: Tip; label?: ReactNode }) {
  return (
    <article className="tip">
      <span className="tip-icon" aria-hidden="true">
        <Icon name="bulb" size={20} />
      </span>
      <div className="tip-body">
        {label != null && <p className="tip-label">{label}</p>}
        <h3 className="tip-title">{tip.title}</h3>
        <p className="tip-text">{tip.body}</p>
      </div>
    </article>
  )
}

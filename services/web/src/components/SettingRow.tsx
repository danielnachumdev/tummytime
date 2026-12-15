import type { ReactNode } from 'react'
import './SettingRow.css'

/** Hairline-separated group of setting rows (matches `List` rhythm). */
export function SettingList({ children }: { children: ReactNode }) {
  return <div className="setting-list">{children}</div>
}

type Props = {
  title: ReactNode
  hint?: ReactNode
  /** The control: Switch, SegmentedControl, Button… */
  children: ReactNode
}

export function SettingRow({ title, hint, children }: Props) {
  return (
    <div className="setting-row">
      <div className="setting-text">
        <span className="setting-title">{title}</span>
        {hint != null && <span className="setting-hint">{hint}</span>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  )
}

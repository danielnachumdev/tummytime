import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './SegmentedControl.css'

export type SegmentOption<T extends string> = {
  value: T
  label: ReactNode
  icon?: IconName
}

type Props<T extends string> = {
  label: string
  value: T
  options: SegmentOption<T>[]
  onChange: (value: T) => void
  stretch?: boolean
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  stretch,
}: Props<T>) {
  return (
    <div
      className={stretch ? 'segmented segmented-stretch' : 'segmented'}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            className={checked ? 'segment active' : 'segment'}
            onClick={() => onChange(option.value)}
          >
            {option.icon && <Icon name={option.icon} size={16} />}
            <span>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

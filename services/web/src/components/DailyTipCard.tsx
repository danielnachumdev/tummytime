import type { ReactNode } from 'react'
import type { Tip } from '../api'
import { CarouselCard, type CarouselCardColors } from './CarouselCard'

export function DailyTipCard({
  tip,
  label,
  colors,
}: {
  tip: Tip
  label?: ReactNode
  colors?: CarouselCardColors
}) {
  return (
    <CarouselCard
      tone="tip"
      icon="bulb"
      kicker={label}
      title={tip.title}
      body={tip.body}
      colors={colors}
    />
  )
}

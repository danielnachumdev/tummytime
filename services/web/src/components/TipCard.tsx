import type { ReactNode } from 'react'
import type { Tip } from '../api'
import { DailyTipCard } from './DailyTipCard'
import type { CarouselCardColors } from './CarouselCard'

/** Daily-tip wrapper kept for Activities and other non-carousel surfaces. */
export function TipCard({
  tip,
  label,
  colors,
}: {
  tip: Tip
  label?: ReactNode
  colors?: CarouselCardColors
}) {
  return <DailyTipCard tip={tip} label={label} colors={colors} />
}

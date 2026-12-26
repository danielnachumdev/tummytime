import type { ReactNode } from 'react'
import { Button, ButtonLink } from './Button'
import { CarouselCard, type CarouselCardColors } from './CarouselCard'

export function CelebrationCard({
  kicker,
  title,
  body,
  href,
  openLabel,
  dismissLabel,
  onDismiss,
  colors,
}: {
  kicker?: ReactNode
  title: ReactNode
  body?: ReactNode
  href: string
  openLabel: ReactNode
  dismissLabel: ReactNode
  onDismiss: () => void
  colors?: CarouselCardColors
}) {
  return (
    <CarouselCard
      tone="celebration"
      icon="star"
      kicker={kicker}
      title={title}
      body={body}
      colors={colors}
      actions={
        <>
          <ButtonLink to={href} variant="secondary">
            {openLabel}
          </ButtonLink>
          <Button variant="ghost" onClick={onDismiss}>
            {dismissLabel}
          </Button>
        </>
      }
    />
  )
}

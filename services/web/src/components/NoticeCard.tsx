import type { ReactNode } from 'react'
import { Button, ButtonLink } from './Button'
import { CarouselCard, type CarouselCardColors } from './CarouselCard'
import type { IconName } from './Icon'

export type NoticeCardTone = 'info' | 'warning' | 'error' | 'success'

const NOTICE_ICONS: Record<NoticeCardTone, IconName> = {
  info: 'info',
  warning: 'alert',
  error: 'alert',
  success: 'check',
}

const NOTICE_ACCENTS: Record<NoticeCardTone, string> = {
  info: 'var(--brand)',
  warning: 'var(--warning)',
  error: 'var(--danger)',
  success: 'var(--success)',
}

export function NoticeCard({
  kicker,
  title,
  body,
  children,
  tone = 'info',
  icon,
  colors,
  actionHref,
  actionLabel,
  dismissLabel,
  onDismiss,
  actions,
}: {
  kicker?: ReactNode
  title?: ReactNode
  body?: ReactNode
  children?: ReactNode
  tone?: NoticeCardTone
  icon?: IconName
  colors?: CarouselCardColors
  actionHref?: string
  actionLabel?: ReactNode
  dismissLabel?: ReactNode
  onDismiss?: () => void
  actions?: ReactNode
}) {
  const resolvedColors: CarouselCardColors = {
    accent: NOTICE_ACCENTS[tone],
    ...colors,
  }
  const resolvedActions =
    actions ??
    (actionHref || onDismiss ? (
      <>
        {actionHref && actionLabel != null ? (
          <ButtonLink to={actionHref} variant="secondary">
            {actionLabel}
          </ButtonLink>
        ) : null}
        {onDismiss && dismissLabel != null ? (
          <Button variant="ghost" onClick={onDismiss}>
            {dismissLabel}
          </Button>
        ) : null}
      </>
    ) : undefined)

  return (
    <CarouselCard
      tone="notice"
      className={`carousel-card-notice-${tone}`}
      icon={icon ?? NOTICE_ICONS[tone]}
      kicker={kicker}
      title={title}
      body={body}
      actions={resolvedActions}
      colors={resolvedColors}
    >
      {children}
    </CarouselCard>
  )
}

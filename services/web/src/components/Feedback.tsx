import type { ReactNode } from 'react'
import { useAlbumLocale } from './AlbumLocaleContext'
import { Icon, type IconName } from './Icon'
import './Feedback.css'

type NoticeTone = 'error' | 'warning' | 'success' | 'info'

const NOTICE_ICONS: Record<NoticeTone, IconName> = {
  error: 'alert',
  warning: 'alert',
  success: 'check',
  info: 'info',
}

type NoticeProps = { tone?: NoticeTone; title?: ReactNode; children: ReactNode }

export function Notice({ tone = 'info', title, children }: NoticeProps) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon name={NOTICE_ICONS[tone]} size={18} />
      <div className="notice-body">
        {title != null && <p className="notice-title">{title}</p>}
        {children}
      </div>
    </div>
  )
}

type EmptyStateProps = {
  icon: IconName
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
}

export function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon">
        <Icon name={icon} size={26} />
      </span>
      <p className="empty-state-title">{title}</p>
      {body != null && <p className="empty-state-body">{body}</p>}
      {action}
    </div>
  )
}

export function LoadingState({ label, fullscreen }: { label?: string; fullscreen?: boolean }) {
  const { t } = useAlbumLocale()
  return (
    <div className={fullscreen ? 'loading-state loading-state-screen' : 'loading-state'} role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label ?? t('loading')}</span>
    </div>
  )
}

function looksLikeStructuredDump(message: string): boolean {
  const trimmed = message.trim()
  return (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  )
}

export function errorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) return fallback
  if (looksLikeStructuredDump(err.message)) return fallback
  return err.message
}

export function apiErrorMessage(
  err: unknown,
  t: (key: string) => string,
  fallbackKey = 'genericError',
): string {
  const message = errorMessage(err, t(fallbackKey))
  return message === 'Invalid request' ? t('invalidRequest') : message
}

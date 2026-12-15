import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type VersionStatus } from '../api'
import {
  appVersionLabelParts,
  hasUsableVersion,
  showVersionUpgrade,
} from '../lib/appVersion'
import './AppVersion.css'

export function useAppVersion(): VersionStatus | null {
  const [info, setInfo] = useState<VersionStatus | null>(null)

  useEffect(() => {
    let cancelled = false
    void api
      .version()
      .then((body) => {
        if (!cancelled) setInfo(body)
      })
      .catch(() => {
        if (!cancelled) setInfo(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return info
}

function ReleaseNotesLink({
  href,
  className,
  title,
  children,
}: {
  href: string | null
  className?: string
  title?: string
  children: ReactNode
}) {
  if (!href) {
    return (
      <span className={className} title={title}>
        {children}
      </span>
    )
  }
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noreferrer"
      title={title}
    >
      {children}
    </a>
  )
}

export function AppVersion({
  info,
  compact = false,
}: {
  info: VersionStatus | null
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (!hasUsableVersion(info)) return null

  const parts = appVersionLabelParts(info)
  const upgrade = showVersionUpgrade(info)
  const label =
    parts.kind === 'upgrade'
      ? t('versionUpgrade', { current: parts.current, latest: parts.latest })
      : `v${parts.current}`
  const href = upgrade ? info.release_url : null
  const title = upgrade
    ? href
      ? t('releaseNotes')
      : t('updateAvailableVersion', { version: info.latest_version })
    : undefined

  const className = [
    'app-version',
    compact ? 'app-version--compact' : 'app-version--footer',
    upgrade ? 'app-version--update' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={className}>
      {!compact && upgrade ? (
        <span className="app-version__badge">{t('updateAvailable')}</span>
      ) : null}
      <ReleaseNotesLink href={href} className="app-version__label" title={title}>
        {label}
      </ReleaseNotesLink>
      {!compact && upgrade && href ? (
        <a
          className="app-version__notes"
          href={href}
          target="_blank"
          rel="noreferrer"
        >
          {t('releaseNotes')}
        </a>
      ) : null}
    </div>
  )
}

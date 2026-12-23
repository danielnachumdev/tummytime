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

  if (compact) {
    return (
      <span className="app-version app-version--compact" dir="ltr">
        {`v${info.version}`}
      </span>
    )
  }

  if (!showVersionUpgrade(info)) return null

  const parts = appVersionLabelParts(info)
  const label = t('versionUpgrade', { current: parts.current, latest: parts.latest as string })
  const href = info.release_url
  const title = href
    ? t('releaseNotes')
    : t('updateAvailableVersion', { version: info.latest_version })

  return (
    <div className="app-version app-version--banner app-version--update">
      <span className="app-version__badge">{t('updateAvailable')}</span>
      <ReleaseNotesLink href={href} className="app-version__label" title={title}>
        {label}
      </ReleaseNotesLink>
      {href ? (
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

/** Update-available banner; renders nothing unless a newer release exists. */
export function AppUpdateNotice() {
  return <AppVersion info={useAppVersion()} />
}

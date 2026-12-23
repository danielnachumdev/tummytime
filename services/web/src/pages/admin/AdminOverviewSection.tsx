import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AdminUsage, type UsageCount, type UsageDayCount } from '../../api'
import { EmptyState, LoadingState, Notice, errorMessage } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { SegmentedControl } from '../../components/SegmentedControl'
import { StatGrid, StatTile } from '../../components/StatTile'
import { careKindMeta } from '../../lib/careKinds'
import './AdminOverviewSection.css'

const WINDOWS = ['7', '30', '90'] as const
type WindowDays = (typeof WINDOWS)[number]

type Props = {
  onError: (message: string) => void
}

type BarRow = { key: string; label: string; count: number }

export function AdminOverviewSection({ onError }: Props) {
  const { t, i18n } = useTranslation()
  const [windowDays, setWindowDays] = useState<WindowDays>('30')
  const [usage, setUsage] = useState<AdminUsage | null>(null)

  useEffect(() => {
    let cancelled = false
    setUsage(null)
    onError('')
    api.admin
      .usage(Number(windowDays))
      .then((next) => {
        if (!cancelled) setUsage(next)
      })
      .catch((err: unknown) => {
        if (!cancelled) onError(errorMessage(err, t('adminLoadFailed')))
      })
    return () => {
      cancelled = true
    }
  }, [windowDays, onError, t])

  const number = new Intl.NumberFormat(i18n.language)
  const n = (value: number) => number.format(value)
  const kindLabel = (row: UsageCount) => {
    const meta = careKindMeta(row.key)
    return meta ? t(meta.labelKey) : row.key
  }
  const share = (part: number, whole: number) =>
    whole > 0 ? t('adminUsageShare', { percent: Math.round((part / whole) * 100) }) : undefined

  return (
    <Section
      title={t('adminUsageTitle')}
      icon="sliders"
      id="admin-overview"
      description={t('adminUsageHint')}
    >
      <Notice tone="info">{t('adminUsagePrivacy')}</Notice>
      <div className="admin-usage-window">
        <SegmentedControl<WindowDays>
          label={t('adminUsageWindow')}
          value={windowDays}
          onChange={setWindowDays}
          options={WINDOWS.map((days) => ({
            value: days,
            label: t(`adminUsageDays${days}`),
          }))}
        />
      </div>
      {!usage ? (
        <LoadingState />
      ) : (
        <div className="admin-usage">
          <UsageGroup title={t('adminUsageScale')}>
            <StatGrid>
              <StatTile icon="home" label={t('adminUsageFamilies')} value={n(usage.families_count)} emphasis />
              <StatTile
                icon="heart"
                label={t('adminUsageActiveFamilies')}
                value={n(usage.families_active_in_window)}
                meta={share(usage.families_active_in_window, usage.families_count)}
                emphasis
              />
              <StatTile
                icon="user"
                label={t('adminUsageUsers')}
                value={n(usage.users_count)}
                meta={t('adminUsageUsersMeta', {
                  enabled: n(usage.users_enabled),
                  disabled: n(usage.users_disabled),
                })}
              />
              <StatTile icon="baby" label={t('adminUsageBabies')} value={n(usage.babies_count)} />
              <StatTile icon="mail" label={t('adminUsageInvitesOpen')} value={n(usage.invites_open)} />
              <StatTile
                icon="userPlus"
                label={t('adminUsageInvitesConsumed')}
                value={n(usage.invites_consumed)}
              />
            </StatGrid>
            <UsageBars
              title={t('adminUsageBetaRequests')}
              rows={usage.beta_requests_by_status.map((row) => ({
                ...row,
                label: t(`adminBetaStatus_${row.key}`),
              }))}
              format={n}
            />
          </UsageGroup>

          <UsageGroup title={t('adminUsageActivity')}>
            <StatGrid>
              <StatTile
                icon="clock"
                label={t('adminUsageCareEvents')}
                value={n(usage.care_events_in_window)}
                emphasis
              />
              <StatTile icon="scale" label={t('adminUsageGrowth')} value={n(usage.growth_entries_in_window)} />
              <StatTile icon="star" label={t('adminUsageMilestones')} value={n(usage.milestones_in_window)} />
              <StatTile icon="image" label={t('adminUsagePhotos')} value={n(usage.media_in_window)} />
              <StatTile icon="drop" label={t('adminUsagePumping')} value={n(usage.pump_sessions_in_window)} />
            </StatGrid>
            <DailyBars days={usage.care_events_by_day} locale={i18n.language} format={n} />
            <UsageBars
              title={t('adminUsageByKind')}
              rows={usage.care_events_by_kind.map((row) => ({ ...row, label: kindLabel(row) }))}
              format={n}
            />
          </UsageGroup>

          <UsageGroup title={t('adminUsageAdoption')}>
            <StatGrid>
              <StatTile
                icon="check"
                label={t('adminUsageOnboarded')}
                value={n(usage.onboarding_completed)}
                meta={share(usage.onboarding_completed, usage.families_count)}
              />
              <StatTile
                icon="drop"
                label={t('adminUsagePumpingOn')}
                value={n(usage.pumping_enabled)}
                meta={share(usage.pumping_enabled, usage.families_count)}
              />
              <StatTile icon="bell" label={t('adminUsagePush')} value={n(usage.push_subscriptions_count)} />
              <StatTile icon="clock" label={t('adminUsageReminders')} value={n(usage.reminders_enabled)} />
              <StatTile
                icon="key"
                label={t('adminUsageTokens')}
                value={n(usage.tokens_active)}
                meta={t('adminUsageTokensRevoked', { count: usage.tokens_revoked })}
              />
              <StatTile icon="link" label={t('adminUsageShares')} value={n(usage.share_links_active)} />
              <StatTile icon="music" label={t('adminUsageTracks')} value={n(usage.tracks_count)} />
            </StatGrid>
            <UsageBars
              title={t('feedLogging')}
              rows={usage.feed_logging_mix.map((row) => ({
                ...row,
                label: t(row.key === 'timer' ? 'feedLoggingTimer' : 'feedLoggingTimestamp'),
              }))}
              format={n}
            />
          </UsageGroup>

          <UsageGroup title={t('adminUsageStorage')}>
            <StatGrid>
              <StatTile icon="image" label={t('adminUsageMediaFiles')} value={n(usage.media_count)} />
              <StatTile
                icon="download"
                label={t('adminUsageMediaSize')}
                value={formatBytes(usage.media_bytes, i18n.language)}
              />
            </StatGrid>
          </UsageGroup>
        </div>
      )}
    </Section>
  )
}

function UsageGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="admin-usage-group">
      <h3 className="admin-usage-heading">{title}</h3>
      {children}
    </div>
  )
}

function UsageBars({
  title,
  rows,
  format,
}: {
  title: string
  rows: BarRow[]
  format: (value: number) => string
}) {
  const { t } = useTranslation()
  const max = Math.max(0, ...rows.map((row) => row.count))
  return (
    <div className="admin-usage-bars">
      <p className="admin-usage-subheading">{title}</p>
      {max === 0 ? (
        <p className="admin-usage-empty">{t('adminUsageNone')}</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.key} className="admin-usage-bar">
              <span className="admin-usage-bar-label">{row.label}</span>
              <span className="admin-usage-bar-track" aria-hidden="true">
                <span
                  className="admin-usage-bar-fill"
                  style={{ inlineSize: `${(row.count / max) * 100}%` }}
                />
              </span>
              <span className="admin-usage-bar-count">{format(row.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DailyBars({
  days,
  locale,
  format,
}: {
  days: UsageDayCount[]
  locale: string
  format: (value: number) => string
}) {
  const { t } = useTranslation()
  const max = Math.max(0, ...days.map((day) => day.count))
  if (max === 0) {
    return <EmptyState icon="clock" title={t('activityChartEmpty')} body={t('adminUsageNoEvents')} />
  }
  const dayLabel = (day: string) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
  return (
    <figure className="admin-usage-daily">
      <figcaption className="admin-usage-subheading">{t('adminUsagePerDay')}</figcaption>
      <div className="admin-usage-daily-plot" role="img" aria-label={t('adminUsagePerDay')}>
        {days.map((day) => (
          <span
            key={day.day}
            className="admin-usage-daily-bar"
            title={`${dayLabel(day.day)}: ${format(day.count)}`}
            style={{ blockSize: `${Math.max((day.count / max) * 100, day.count ? 4 : 0)}%` }}
          />
        ))}
      </div>
      <div className="admin-usage-daily-axis">
        <span>{dayLabel(days[0].day)}</span>
        <span>{dayLabel(days[days.length - 1].day)}</span>
      </div>
    </figure>
  )
}

function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`
}

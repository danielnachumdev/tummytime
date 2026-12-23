import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AdminUsage, type UsageCount } from '../../api'
import { EmptyState, LoadingState, Notice, errorMessage } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { SegmentedControl } from '../../components/SegmentedControl'
import { StatGrid, StatTile } from '../../components/StatTile'
import { careKindMeta } from '../../lib/careKinds'
import { UsageBars, UsageMix, UsageTrend, type UsageSegment } from './AdminUsageCharts'
import './AdminOverviewSection.css'

const WINDOWS = ['7', '30', '90'] as const
type WindowDays = (typeof WINDOWS)[number]

const BETA_STATUS_TONES: Record<string, string> = {
  pending: 'milestone',
  approved: 'success',
  rejected: 'danger',
  waitlisted: 'sleep',
}

type Props = {
  onError: (message: string) => void
}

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
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' })
  const share = (part: number, whole: number) =>
    whole > 0 ? t('adminUsageShare', { percent: Math.round((part / whole) * 100) }) : undefined
  const kindSegment = (row: UsageCount): UsageSegment => {
    const meta = careKindMeta(row.key)
    return {
      key: row.key,
      label: meta ? t(meta.labelKey) : row.key,
      value: row.count,
      tone: meta?.tone ?? 'brand',
      icon: meta?.icon,
    }
  }

  return (
    <Section
      title={t('adminUsageTitle')}
      icon="sliders"
      id="admin-overview"
      description={t('adminUsageHint')}
      action={
        <SegmentedControl<WindowDays>
          label={t('adminUsageWindow')}
          value={windowDays}
          onChange={setWindowDays}
          options={WINDOWS.map((days) => ({
            value: days,
            label: t(`adminUsageDays${days}`),
          }))}
        />
      }
    >
      <Notice tone="info">{t('adminUsagePrivacy')}</Notice>
      {!usage ? (
        <LoadingState />
      ) : (
        <div className="admin-usage">
          <div className="admin-usage-headline">
            <StatGrid>
              <StatTile
                icon="home"
                tone="brand"
                label={t('adminUsageFamilies')}
                value={n(usage.families_count)}
                emphasis
              />
              <StatTile
                icon="heart"
                tone="success"
                label={t('adminUsageActiveFamilies')}
                value={n(usage.families_active_in_window)}
                meta={share(usage.families_active_in_window, usage.families_count)}
                emphasis
              />
              <StatTile
                icon="user"
                tone="feed-bottle"
                label={t('adminUsageUsers')}
                value={n(usage.users_count)}
                meta={t('adminUsageUsersMeta', {
                  enabled: n(usage.users_enabled),
                  disabled: n(usage.users_disabled),
                })}
                emphasis
              />
              <StatTile
                icon="baby"
                tone="feed-left"
                label={t('adminUsageBabies')}
                value={n(usage.babies_count)}
                emphasis
              />
            </StatGrid>
            <p className="admin-usage-updated">
              {t('adminUsageUpdated', {
                when: new Date(usage.generated_at).toLocaleString(i18n.language, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </p>
          </div>

          <Section
            title={t('adminUsageActivity')}
            icon="clock"
            id="admin-usage-activity"
            variant="raised"
            headingLevel={3}
            className="admin-usage-card"
          >
            <div className="admin-usage-figure">
              <div className="admin-usage-figure-head">
                <p className="subheading">{t('adminUsagePerDay')}</p>
                <div className="admin-usage-figure-stat">
                  <span className="admin-usage-figure-value">{n(usage.care_events_in_window)}</span>
                  <span className="admin-usage-figure-how">
                    {t('adminUsageDailyAverage', {
                      value: n(Math.round(usage.care_events_in_window / Math.max(1, usage.window_days))),
                    })}
                  </span>
                </div>
              </div>
              {usage.care_events_by_day.some((day) => day.count > 0) ? (
                <UsageTrend
                  days={usage.care_events_by_day}
                  label={t('adminUsagePerDay')}
                  locale={i18n.language}
                  format={n}
                />
              ) : (
                <EmptyState icon="clock" title={t('activityChartEmpty')} body={t('adminUsageNoEvents')} />
              )}
            </div>
            <div className="admin-usage-figure">
              <p className="subheading">{t('adminUsageByKind')}</p>
              <UsageBars segments={usage.care_events_by_kind.map(kindSegment)} format={n} />
            </div>
            <StatGrid compact>
              <StatTile icon="scale" tone="tummytime" label={t('adminUsageGrowth')} value={n(usage.growth_entries_in_window)} />
              <StatTile icon="star" tone="milestone" label={t('adminUsageMilestones')} value={n(usage.milestones_in_window)} />
              <StatTile icon="image" tone="bath" label={t('adminUsagePhotos')} value={n(usage.media_in_window)} />
              <StatTile icon="drop" tone="feed-bottle" label={t('adminUsagePumping')} value={n(usage.pump_sessions_in_window)} />
            </StatGrid>
          </Section>

          <Section
            title={t('adminUsageAccess')}
            icon="home"
            id="admin-usage-scale"
            variant="raised"
            headingLevel={3}
            className="admin-usage-card"
          >
            <StatGrid compact>
              <StatTile icon="mail" label={t('adminUsageInvitesOpen')} value={n(usage.invites_open)} />
              <StatTile icon="userPlus" label={t('adminUsageInvitesConsumed')} value={n(usage.invites_consumed)} />
            </StatGrid>
            <div className="admin-usage-figure">
              <p className="subheading">{t('adminUsageBetaRequests')}</p>
              <UsageMix
                segments={usage.beta_requests_by_status.map((row) => ({
                  key: row.key,
                  label: t(`adminBetaStatus_${row.key}`),
                  value: row.count,
                  tone: BETA_STATUS_TONES[row.key] ?? 'brand',
                }))}
                format={n}
              />
            </div>
          </Section>

          <Section
            title={t('adminUsageAdoption')}
            icon="star"
            id="admin-usage-adoption"
            variant="raised"
            headingLevel={3}
            className="admin-usage-card"
          >
            <div className="admin-usage-figure">
              <p className="subheading">{t('adminUsageOfFamilies')}</p>
              <UsageBars
                max={usage.families_count}
                format={(value) => percent.format(usage.families_count > 0 ? value / usage.families_count : 0)}
                segments={[
                  {
                    key: 'onboarded',
                    label: t('adminUsageOnboarded'),
                    value: usage.onboarding_completed,
                    tone: 'success',
                    icon: 'check',
                  },
                  {
                    key: 'pumping',
                    label: t('adminUsagePumpingOn'),
                    value: usage.pumping_enabled,
                    tone: 'feed-bottle',
                    icon: 'drop',
                  },
                ]}
              />
            </div>
            <div className="admin-usage-figure">
              <p className="subheading">{t('feedLogging')}</p>
              <UsageMix
                segments={usage.feed_logging_mix.map((row) => ({
                  key: row.key,
                  label: t(row.key === 'timer' ? 'feedLoggingTimer' : 'feedLoggingTimestamp'),
                  value: row.count,
                  tone: row.key === 'timer' ? 'brand' : 'feed-right',
                }))}
                format={n}
              />
            </div>
            <StatGrid compact>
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
          </Section>

          <Section
            title={t('adminUsageStorage')}
            icon="image"
            id="admin-usage-storage"
            variant="raised"
            headingLevel={3}
            className="admin-usage-card"
          >
            <StatGrid compact>
              <StatTile icon="image" tone="bath" label={t('adminUsageMediaFiles')} value={n(usage.media_count)} />
              <StatTile
                icon="download"
                tone="bath"
                label={t('adminUsageMediaSize')}
                value={formatBytes(usage.media_bytes, i18n.language)}
              />
            </StatGrid>
          </Section>
        </div>
      )}
    </Section>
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

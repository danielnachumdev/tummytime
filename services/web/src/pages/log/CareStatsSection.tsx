import { useTranslation } from 'react-i18next'
import type { CareEvent, CareStats } from '../../api'
import { CareActivityChart } from '../../components/CareActivityChart'
import { CareDayTimeline } from '../../components/CareDayTimeline'
import { JournalKindFilterControl } from '../../components/JournalKindFilter'
import { SegmentedControl } from '../../components/SegmentedControl'
import { StatGrid, StatTile } from '../../components/StatTile'
import type { StatsWindow } from '../../lib/careActivitySeries'
import { CARE_KINDS } from '../../lib/careKinds'
import { filterByKind, matchesKindFilter, type JournalKindFilter } from '../../lib/journalKindFilter'
import { formatDuration } from '../../lib/weekSheet'

type Props = {
  stats: CareStats | null
  events: CareEvent[]
  statsWindow: StatsWindow
  onWindow: (window: StatsWindow) => void
  kindFilter?: JournalKindFilter
  onKindFilter?: (filter: JournalKindFilter) => void
}

export function CareStatsSection({
  stats,
  events,
  statsWindow,
  onWindow,
  kindFilter = 'all',
  onKindFilter,
}: Props) {
  const { t } = useTranslation()
  const visibleEvents = filterByKind(events, kindFilter)
  const visibleKinds = CARE_KINDS.filter((k) => matchesKindFilter(k.kind, kindFilter))
  const feeds =
    (stats?.counts.feed_left ?? 0) +
    (stats?.counts.feed_right ?? 0) +
    (stats?.counts.feed_bottle ?? 0)
  const diapers =
    stats?.diaper_changes ?? (stats?.counts.pee ?? 0) + (stats?.counts.poop ?? 0)
  const sleeps = stats?.counts.sleep ?? 0
  const showFeeds = kindFilter === 'all' || kindFilter === 'feed'
  const showDiapers = kindFilter === 'all' || kindFilter === 'diaper'
  const showSleep = kindFilter === 'all' || kindFilter === 'sleep'

  return (
    <div className="care-stats">
      {onKindFilter && <JournalKindFilterControl value={kindFilter} onChange={onKindFilter} />}
      <SegmentedControl<StatsWindow>
        label={t('stats')}
        value={statsWindow}
        onChange={onWindow}
        options={[
          { value: 'today', label: t('today') },
          { value: '7d', label: t('last7') },
          { value: '30d', label: t('last30') },
        ]}
      />
      <StatGrid>
        {showFeeds && (
          <StatTile label={t('feeds')} value={feeds} icon="breastLeft" tone="feed-left" emphasis />
        )}
        {showDiapers && (
          <StatTile label={t('diapers')} value={diapers} icon="poop" tone="poop" emphasis />
        )}
        {showSleep && (
          <StatTile
            label={t('sleeps')}
            value={formatDuration(stats?.sleep_duration_seconds ?? 0) ?? sleeps}
            meta={t('sleepCountMeta', { count: sleeps })}
            icon="moon"
            tone="sleep"
            emphasis
          />
        )}
        {showSleep && (
          <StatTile
            label={t('awake')}
            value={formatDuration(stats?.awake_seconds ?? 0) ?? t('durationZero')}
            icon="sun"
            tone="wakeup"
            emphasis
          />
        )}
      </StatGrid>
      <StatGrid compact>
        {visibleKinds.map((k) => (
          <StatTile
            key={k.kind}
            label={t(k.labelKey)}
            value={stats?.counts[k.kind] ?? 0}
            icon={k.icon}
            tone={k.tone}
          />
        ))}
      </StatGrid>
      <div className="care-visuals">
        <h3 className="subheading">{t('activityChart')}</h3>
        <CareActivityChart events={visibleEvents} window={statsWindow} kinds={visibleKinds} />
        <h3 className="subheading">{t('activityTimeline')}</h3>
        <CareDayTimeline events={visibleEvents} window={statsWindow} kindFilter={kindFilter} />
      </div>
    </div>
  )
}

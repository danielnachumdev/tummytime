import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent, type CareStats } from '../api'
import { useRouteBaby } from '../babies'
import { Button } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { StatGrid, StatTile } from '../components/StatTile'
import { CARE_KINDS, careKindMeta } from '../lib/careKinds'
import { dayKey, formatAge, formatDayHeading, formatHoursAgo, formatTime, parseApiDate } from '../lib/format'
import { useQuickLog } from '../lib/useQuickLog'

type StatsWindow = 'today' | '7d' | '30d'

type DayGroup = { key: string; date: Date; events: (CareEvent & { at: Date })[] }

function groupByDay(events: CareEvent[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const event of events) {
    const at = parseApiDate(event.recorded_at)
    const key = dayKey(at)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.events.push({ ...event, at })
    else groups.push({ key, date: at, events: [{ ...event, at }] })
  }
  return groups
}

export function BabyLogPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const [baby, setBaby] = useState<Baby | null>(null)
  const [events, setEvents] = useState<CareEvent[]>([])
  const [stats, setStats] = useState<CareStats | null>(null)
  const [statsWindow, setStatsWindow] = useState<StatsWindow>('today')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [b, e, s] = await Promise.all([
        api.getBaby(id),
        api.listEvents(id),
        api.stats(id, statsWindow),
      ])
      setBaby(b)
      setEvents(e)
      setStats(s)
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, statsWindow, t])

  useEffect(() => {
    void load()
  }, [load])

  const { busyKind, log } = useQuickLog(id, load)
  const groups = useMemo(() => groupByDay(events), [events])

  async function removeEvent(event: CareEvent) {
    if (!window.confirm(t('confirmDeleteEvent'))) return
    try {
      await api.deleteEvent(id, event.id)
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const feeds = (stats?.counts.feed_left ?? 0) + (stats?.counts.feed_right ?? 0)
  const diapers = (stats?.counts.pee ?? 0) + (stats?.counts.poop ?? 0)

  return (
    <>
      <PageHeader eyebrow={baby.name} title={t('navLog')} subtitle={formatAge(baby.age_days, t)} />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        <QuickLogButtons stats={stats} busyKind={busyKind} onLog={(kind) => void log(kind)} />
      </Section>

      <Section
        title={t('stats')}
        action={
          <SegmentedControl<StatsWindow>
            label={t('stats')}
            value={statsWindow}
            onChange={setStatsWindow}
            options={[
              { value: 'today', label: t('today') },
              { value: '7d', label: t('last7') },
              { value: '30d', label: t('last30') },
            ]}
          />
        }
      >
        <StatGrid>
          <StatTile label={t('feeds')} value={feeds} icon="heart" tone="feed-left" />
          <StatTile label={t('diapers')} value={diapers} icon="diaper" tone="poop" />
          {CARE_KINDS.map((k) => (
            <StatTile
              key={k.kind}
              label={t(k.labelKey)}
              value={stats?.counts[k.kind] ?? 0}
              tone={k.tone}
              meta={
                stats?.hours_since[k.kind] != null
                  ? formatHoursAgo(stats.hours_since[k.kind] as number, i18n.language)
                  : t('notYet')
              }
            />
          ))}
        </StatGrid>
      </Section>

      <Section title={t('timeline')} icon="clock">
        {groups.length === 0 ? (
          <EmptyState icon="clock" title={t('timelineEmpty')} body={t('timelineEmptyHint')} />
        ) : (
          groups.map((group) => (
            <div key={group.key} className="timeline-day">
              <h3 className="timeline-day-heading">
                {formatDayHeading(group.date, i18n.language, t)}
                <span className="section-count">{group.events.length}</span>
              </h3>
              <List>
                {group.events.map((event) => {
                  const meta = careKindMeta(event.kind)
                  return (
                    <ListRow
                      key={event.id}
                      icon={meta?.icon ?? 'clock'}
                      tone={meta?.tone}
                      title={meta ? t(meta.labelKey) : event.kind}
                      meta={formatTime(event.at, i18n.language)}
                      trailing={
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="trash"
                          iconOnly
                          aria-label={t('delete')}
                          title={t('delete')}
                          onClick={() => void removeEvent(event)}
                        />
                      }
                    />
                  )
                })}
              </List>
            </div>
          ))
        )}
      </Section>
    </>
  )
}

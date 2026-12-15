import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent, type CareEventImportResult, type CareStats } from '../api'
import { useRouteBaby } from '../babies'
import { Button } from '../components/Button'
import { CareActivityChart } from '../components/CareActivityChart'
import { CareDayTimeline } from '../components/CareDayTimeline'
import { Disclosure } from '../components/Disclosure'
import { TextField } from '../components/Field'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { StatGrid, StatTile } from '../components/StatTile'
import { useToast } from '../components/Toast'
import type { StatsWindow } from '../lib/careActivitySeries'
import { CARE_KINDS, careKindMeta } from '../lib/careKinds'
import {
  datetimeLocalToIso,
  dayKey,
  formatAge,
  formatDayHeading,
  formatHoursAgo,
  formatTime,
  parseApiDate,
  toDatetimeLocalValue,
} from '../lib/format'
import { useQuickLog } from '../lib/useQuickLog'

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
  const toast = useToast()
  useRouteBaby(id)
  const [baby, setBaby] = useState<Baby | null>(null)
  const [events, setEvents] = useState<CareEvent[]>([])
  const [stats, setStats] = useState<CareStats | null>(null)
  const [statsWindow, setStatsWindow] = useState<StatsWindow>('today')
  const [error, setError] = useState('')
  const [csvBusy, setCsvBusy] = useState<'export' | 'import' | null>(null)
  const [importResult, setImportResult] = useState<CareEventImportResult | null>(null)
  const [customTime, setCustomTime] = useState('')
  const [useCustomTime, setUseCustomTime] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  async function exportCsv() {
    setCsvBusy('export')
    setError('')
    try {
      const { blob, filename } = await api.exportEventsCsv(id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
      toast({ message: t('csvExportDone') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setCsvBusy(null)
    }
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return
    setCsvBusy('import')
    setError('')
    setImportResult(null)
    try {
      const result = await api.importEventsCsv(id, file)
      setImportResult(result)
      await load()
      toast({
        message: t('csvImportSummary', {
          created: result.created,
          skipped: result.skipped,
          errors: result.errors.length,
        }),
      })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setCsvBusy(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const feeds =
    (stats?.counts.feed_left ?? 0) +
    (stats?.counts.feed_right ?? 0) +
    (stats?.counts.feed_bottle ?? 0)
  const diapers = (stats?.counts.pee ?? 0) + (stats?.counts.poop ?? 0)

  return (
    <>
      <PageHeader eyebrow={baby.name} title={t('navLog')} subtitle={formatAge(baby.age_days, t)} />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        <QuickLogButtons
          stats={stats}
          busyKind={busyKind}
          onLog={(kind) => {
            const recordedAt =
              useCustomTime && customTime ? datetimeLocalToIso(customTime) : undefined
            void log(kind, recordedAt)
          }}
        />
        <Disclosure label={t('customTime')} icon="clock">
          <TextField
            label={t('recordedAt')}
            type="datetime-local"
            value={customTime || toDatetimeLocalValue()}
            onFocus={() => {
              if (!customTime) setCustomTime(toDatetimeLocalValue())
              setUseCustomTime(true)
            }}
            onChange={(e) => {
              setCustomTime(e.target.value)
              setUseCustomTime(Boolean(e.target.value))
            }}
            hint={useCustomTime ? t('customTimeActiveHint') : t('customTimeHint')}
          />
          {useCustomTime && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setCustomTime('')
                setUseCustomTime(false)
              }}
            >
              {t('useCurrentTime')}
            </Button>
          )}
        </Disclosure>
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
          <StatTile label={t('feeds')} value={feeds} icon="breastLeft" tone="feed-left" />
          <StatTile label={t('diapers')} value={diapers} icon="poop" tone="poop" />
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
        <div className="care-visuals">
          <h3 className="care-visuals-heading">{t('activityChart')}</h3>
          <CareActivityChart events={events} window={statsWindow} />
          <h3 className="care-visuals-heading">{t('activityTimeline')}</h3>
          <CareDayTimeline events={events} window={statsWindow} />
        </div>
      </Section>

      <Section title={t('timeline')} icon="clock" description={t('timelineRecordsHint')}>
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
                      meta={
                        event.reporter_display_name
                          ? `${formatTime(event.at, i18n.language)} · ${t('reportedBy', {
                              name: event.reporter_display_name,
                            })}`
                          : formatTime(event.at, i18n.language)
                      }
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

      <Section title={t('csvBackup')} icon="download" description={t('csvBackupHint')}>
        <p className="csv-schema">{t('csvSchema')}</p>
        <p className="setting-hint">{t('csvIdempotencyHint')}</p>
        <div className="csv-actions">
          <Button
            variant="secondary"
            icon="download"
            busy={csvBusy === 'export'}
            onClick={() => void exportCsv()}
          >
            {t('csvExport')}
          </Button>
          <Button
            variant="secondary"
            icon="upload"
            busy={csvBusy === 'import'}
            onClick={() => fileInputRef.current?.click()}
          >
            {t('csvImport')}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="visually-hidden"
            aria-label={t('csvImport')}
            onChange={(e) => void onImportFile(e.target.files?.[0])}
          />
        </div>
        {importResult && (
          <div className="csv-import-result">
            <Notice tone={importResult.errors.length ? 'error' : 'info'}>
              {t('csvImportSummary', {
                created: importResult.created,
                skipped: importResult.skipped,
                errors: importResult.errors.length,
              })}
            </Notice>
            {importResult.errors.length > 0 && (
              <ul className="csv-import-errors">
                {importResult.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Section>
    </>
  )
}

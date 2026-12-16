import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent, type CareEventImportResult, type CareStats } from '../api'
import { useRouteBaby } from '../babies'
import { Button, ButtonLink } from '../components/Button'
import { CareActivityChart } from '../components/CareActivityChart'
import { CareDayTimeline } from '../components/CareDayTimeline'
import { DiaryTimeline } from '../components/DiaryTimeline'
import { Disclosure } from '../components/Disclosure'
import { TextField } from '../components/Field'
import { errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { StatGrid, StatTile } from '../components/StatTile'
import { useToast } from '../components/Toast'
import { TummytimeTimerBanner } from '../components/TummytimeTimerBanner'
import type { StatsWindow } from '../lib/careActivitySeries'
import { CARE_KINDS, type CareKind } from '../lib/careKinds'
import {
  datetimeLocalToIso,
  formatAge,
  formatDate,
  formatTime,
  toDatetimeLocalValue,
} from '../lib/format'
import { Icon } from '../components/Icon'
import { useConfirmDialog } from '../lib/useConfirmDialog'
import { useQuickLog } from '../lib/useQuickLog'
import { useTummytimeTimer } from '../lib/useTummytimeTimer'
import './BabyLogPage.css'

export function BabyLogPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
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

  const tummyTimer = useTummytimeTimer(id, load)
  const { busyKind, log } = useQuickLog(id, load, tummyTimer.start)

  async function removeEvent(event: CareEvent) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeleteEvent'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    try {
      await api.deleteEvent(id, event.id)
      await load()
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  async function saveEvent(
    event: CareEvent,
    patch: {
      kind: CareKind
      recorded_at: string
      duration_seconds: number | null
      notes: string | null
    },
  ) {
    try {
      await api.updateEvent(id, event.id, patch)
      await load()
      toast({ message: t('eventUpdated') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
      throw err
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
  const sleeps = stats?.counts.sleep ?? 0
  const customAt = useCustomTime && customTime ? new Date(customTime) : null
  const customAtLabel =
    customAt && !Number.isNaN(customAt.getTime())
      ? `${formatDate(customAt, i18n.language)} · ${formatTime(customAt, i18n.language)}`
      : null

  function resetCustomTime() {
    setCustomTime('')
    setUseCustomTime(false)
  }

  return (
    <>
      {confirmDialog}
      <PageHeader
        eyebrow={baby.name}
        title={t('navLog')}
        subtitle={formatAge(baby.age_days, t)}
        actions={
          <ButtonLink to={`/babies/${id}/week`} variant="secondary" size="sm" icon="download">
            {t('openWeekSheet')}
          </ButtonLink>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        {tummyTimer.timer && (
          <TummytimeTimerBanner
            timer={tummyTimer.timer}
            elapsedSeconds={tummyTimer.elapsedSeconds}
            busy={tummyTimer.busy}
            onStop={() => void tummyTimer.stop()}
          />
        )}
        {customAtLabel && (
          <div className="custom-time-banner" role="status">
            <Icon name="clock" size={18} />
            <div className="custom-time-banner-body">
              <p>
                {t('customTimeActiveHint')} <strong>{customAtLabel}</strong>
              </p>
              <Button variant="ghost" size="sm" onClick={resetCustomTime}>
                {t('useCurrentTime')}
              </Button>
            </div>
          </div>
        )}
        <QuickLogButtons
          stats={stats}
          busyKind={busyKind}
          showCounts={statsWindow === 'today'}
          tummytimeElapsedSeconds={tummyTimer.timer ? tummyTimer.elapsedSeconds : null}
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
            hint={t('customTimeHint')}
          />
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
          <StatTile label={t('feeds')} value={feeds} icon="breastLeft" tone="feed-left" emphasis />
          <StatTile label={t('diapers')} value={diapers} icon="poop" tone="poop" emphasis />
          <StatTile label={t('sleeps')} value={sleeps} icon="moon" tone="sleep" emphasis />
        </StatGrid>
        <StatGrid compact>
          {CARE_KINDS.map((k) => (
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
          <CareActivityChart events={events} window={statsWindow} />
          <h3 className="subheading">{t('activityTimeline')}</h3>
          <CareDayTimeline events={events} window={statsWindow} />
        </div>
      </Section>

      <Section title={t('timeline')} icon="clock" description={t('timelineRecordsHint')}>
        <DiaryTimeline
          events={events}
          onDelete={(event) => void removeEvent(event)}
          onSave={saveEvent}
        />
      </Section>

      <Section title={t('csvBackup')} icon="download" description={t('csvBackupHint')}>
        <div className="csv-notes">
          <p className="csv-schema">{t('csvSchema')}</p>
          <p>{t('csvIdempotencyHint')}</p>
        </div>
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

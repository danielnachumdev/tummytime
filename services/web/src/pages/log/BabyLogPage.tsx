import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type CareEvent, type CareEventImportResult, type CareStats } from '../../api'
import { useRouteBaby } from '../../babies'
import { Button } from '../../components/Button'
import { DiaryTimeline } from '../../components/DiaryTimeline'
import { Disclosure } from '../../components/Disclosure'
import { List, ListRow } from '../../components/List'
import { TextField } from '../../components/Field'
import { errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { PageHeader } from '../../components/PageHeader'
import { LogWhenChips } from '../../components/LogWhenChips'
import { QuickLogButtons } from '../../components/QuickLogButtons'
import { Section } from '../../components/Section'
import { SleepDayTotals } from '../../components/SleepDayTotals'
import { FeedTimerBanner } from '../../components/FeedTimerBanner'
import { SleepTimerBanner } from '../../components/SleepTimerBanner'
import { useToast } from '../../components/Toast'
import { TummytimeTimerBanner } from '../../components/TummytimeTimerBanner'
import type { StatsWindow } from '../../lib/careActivitySeries'
import { BabyNameLabel } from '../../components/BabyNameLabel'
import { displayBabyName } from '../../lib/babyName'
import { careKindNeedsDetails, isCareKind, type CareKind } from '../../lib/careKinds'
import {
  datetimeLocalToIso,
  formatAge,
  formatDate,
  formatTime,
  toDatetimeLocalValue,
} from '../../lib/format'
import { Icon } from '../../components/Icon'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { useTransferProgress } from '../../hooks/useTransferProgress'
import { useFamilyCarePrefs } from '../../hooks/useFamilyQuickActions'
import { useFeedTimer } from '../../hooks/useFeedTimer'
import { useQuickLog } from '../../hooks/useQuickLog'
import { useSleepTimer } from '../../hooks/useSleepTimer'
import { useTummytimeTimer } from '../../hooks/useTummytimeTimer'
import { LOG_WHEN_NOW, logWhenToIso, type LogWhen } from '../../lib/logWhen'
import { CareCsvSection } from './CareCsvSection'
import { CareDetailLog } from './CareDetailLog'
import { CareStatsSection } from './CareStatsSection'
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
  const [todayStats, setTodayStats] = useState<CareStats | null>(null)
  const [todayStatsAt, setTodayStatsAt] = useState(0)
  const [statsWindow, setStatsWindow] = useState<StatsWindow>('today')
  const [error, setError] = useState('')
  const [csvBusy, setCsvBusy] = useState<'export' | 'import' | null>(null)
  const transfer = useTransferProgress()
  const [importResult, setImportResult] = useState<CareEventImportResult | null>(null)
  const [customTime, setCustomTime] = useState('')
  const [useCustomTime, setUseCustomTime] = useState(false)
  const [logWhen, setLogWhen] = useState<LogWhen>(LOG_WHEN_NOW)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedDetail = searchParams.get('detail')
  const detailKind = requestedDetail && isCareKind(requestedDetail) ? requestedDetail : undefined
  const [detailsOpen, setDetailsOpen] = useState(Boolean(detailKind))
  const { quickKinds, feedLogging } = useFamilyCarePrefs()

  const load = useCallback(async () => {
    try {
      const [b, e, s, today] = await Promise.all([
        api.getBaby(id),
        api.listEvents(id),
        api.stats(id, statsWindow),
        statsWindow === 'today' ? Promise.resolve(null) : api.stats(id, 'today'),
      ])
      setBaby(b)
      setEvents(e)
      setStats(s)
      setTodayStats(today ?? s)
      setTodayStatsAt(Date.now())
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, statsWindow, t])

  useEffect(() => {
    void load()
  }, [load])

  const tummyTimer = useTummytimeTimer(id, load)
  const sleepTimer = useSleepTimer(id, load)
  const reloadCare = useCallback(async () => {
    await load()
    await sleepTimer.refresh()
  }, [load, sleepTimer.refresh])
  const feedTimer = useFeedTimer(id, reloadCare)
  const { busyKind, log } = useQuickLog(id, reloadCare, {
    onStartTummytimeTimer: tummyTimer.start,
    onStartSleepTimer: sleepTimer.start,
    onStopSleepTimer: sleepTimer.stop,
    sleepRunning: sleepTimer.timer != null,
    feedLogging,
    feedRunningKind: feedTimer.timer?.kind ?? null,
    onStartFeedTimer: feedTimer.start,
    onStopFeedTimer: (endedAtIso) => feedTimer.stop({ endedAtIso }),
  })

  useEffect(() => {
    if (detailKind) setDetailsOpen(true)
  }, [detailKind])

  function openDetail(kind: CareKind) {
    setDetailsOpen(true)
    const next = new URLSearchParams(searchParams)
    next.set('detail', kind)
    setSearchParams(next, { replace: true })
  }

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
      await sleepTimer.refresh()
      await feedTimer.refresh()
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
      amount: number | null
      amount_unit: string | null
      label: string | null
      detail: string | null
      milk_kind: 'formula' | 'expressed' | null
      start_side: 'left' | 'right' | null
    },
  ) {
    try {
      await api.updateEvent(id, event.id, patch)
      await reloadCare()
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
      const { blob, filename } = await api.exportEventsCsv(id, { onProgress: transfer.onProgress })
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
      transfer.clearProgress()
      setCsvBusy(null)
    }
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return
    setCsvBusy('import')
    setError('')
    setImportResult(null)
    try {
      const result = await api.importEventsCsv(id, file, { onProgress: transfer.onProgress })
      setImportResult(result)
      await reloadCare()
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
      transfer.clearProgress()
      setCsvBusy(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const customAt = useCustomTime && customTime ? new Date(customTime) : null
  const customAtLabel =
    customAt && !Number.isNaN(customAt.getTime())
      ? `${formatDate(customAt, i18n.language)} · ${formatTime(customAt, i18n.language)}`
      : null

  function resetCustomTime() {
    setCustomTime('')
    setUseCustomTime(false)
    setLogWhen(LOG_WHEN_NOW)
  }

  function applyLogWhen(next: LogWhen) {
    setLogWhen(next)
    if (next.kind === 'custom') {
      setCustomTime(next.value)
      setUseCustomTime(true)
      return
    }
    setCustomTime('')
    setUseCustomTime(false)
  }

  const recordedAtIso =
    logWhen.kind === 'custom' && customTime
      ? datetimeLocalToIso(customTime)
      : logWhenToIso(logWhen)

  return (
    <>
      {confirmDialog}
      <PageHeader
        eyebrow={<BabyNameLabel name={displayBabyName(baby, i18n.language)} />}
        title={t('navLog')}
        subtitle={formatAge(baby.age_days, t)}
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        <SleepDayTotals
          stats={todayStats}
          sleeping={sleepTimer.timer != null}
          statsLoadedAt={todayStatsAt}
        />
        {sleepTimer.timer && (
          <SleepTimerBanner
            timer={sleepTimer.timer}
            elapsedSeconds={sleepTimer.elapsedSeconds}
            busy={sleepTimer.busy}
            onWake={() =>
              void sleepTimer.stop(recordedAtIso).then((ok) => {
                if (ok) resetCustomTime()
              })
            }
            onCancel={() => void sleepTimer.cancel()}
          />
        )}
        {feedTimer.timer && (
          <FeedTimerBanner
            timer={feedTimer.timer}
            elapsedSeconds={feedTimer.elapsedSeconds}
            busy={feedTimer.busy}
            onStop={(amount) =>
              void feedTimer.stop({ endedAtIso: recordedAtIso, amount }).then((ok) => {
                if (ok) resetCustomTime()
              })
            }
            onCancel={() => void feedTimer.cancel()}
          />
        )}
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
        {quickKinds.length === 0 ? (
          <p className="quick-log-empty">
            {t('quickActionsEmpty')}{' '}
            <Link to="/settings#quick-actions">{t('quickActionsSettings')}</Link>
          </p>
        ) : (
          <QuickLogButtons
            stats={stats}
            busyKind={busyKind}
            kinds={quickKinds}
            showCounts={statsWindow === 'today'}
            tummytimeElapsedSeconds={tummyTimer.timer ? tummyTimer.elapsedSeconds : null}
            sleepElapsedSeconds={sleepTimer.timer ? sleepTimer.elapsedSeconds : null}
            feedTimerMode={feedLogging === 'timer'}
            feedRunningKind={feedTimer.timer?.kind ?? null}
            feedElapsedSeconds={feedTimer.timer ? feedTimer.elapsedSeconds : null}
            onLog={(kind) => {
              if (careKindNeedsDetails(kind)) {
                openDetail(kind)
                return
              }
              void log(kind, recordedAtIso).then((ok) => {
                if (ok) resetCustomTime()
              })
            }}
          />
        )}
        <LogWhenChips value={logWhen} onChange={applyLogWhen} />
        <Disclosure label={t('customTime')} icon="clock">
          <TextField
            label={t('recordedAt')}
            type="datetime-local"
            value={customTime || toDatetimeLocalValue()}
            onFocus={() => {
              if (!customTime) setCustomTime(toDatetimeLocalValue())
              setUseCustomTime(true)
              setLogWhen({ kind: 'custom', value: customTime || toDatetimeLocalValue() })
            }}
            onChange={(e) => {
              setCustomTime(e.target.value)
              setUseCustomTime(Boolean(e.target.value))
              setLogWhen(
                e.target.value ? { kind: 'custom', value: e.target.value } : LOG_WHEN_NOW,
              )
            }}
            hint={t('customTimeHint')}
          />
        </Disclosure>
        <Disclosure
          label={t('logDetails')}
          icon="plus"
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
        >
          <CareDetailLog
            babyId={id}
            recordedAt={recordedAtIso}
            initialKind={detailKind}
            onSaved={reloadCare}
          />
        </Disclosure>
      </Section>

      <Section title={t('timeline')} icon="clock" description={t('timelineRecordsHint')}>
        <DiaryTimeline
          events={events}
          onDelete={(event) => void removeEvent(event)}
          onSave={saveEvent}
        />
      </Section>

      <div className="log-tools">
        <List>
          <ListRow title={t('openWeekSheet')} icon="calendar" to={`/babies/${id}/week`} />
        </List>
        <Disclosure label={t('stats')} icon="sprout" meta={t('logStatsHint')}>
          <CareStatsSection
            stats={stats}
            events={events}
            statsWindow={statsWindow}
            onWindow={setStatsWindow}
          />
        </Disclosure>

        <Disclosure label={t('csvBackup')} icon="download" meta={t('csvBackupHint')}>
          <CareCsvSection
            csvBusy={csvBusy}
            importResult={importResult}
            fileInputRef={fileInputRef}
            transfer={transfer.progress}
            onExport={() => void exportCsv()}
            onImportFile={(file) => void onImportFile(file)}
          />
        </Disclosure>
      </div>
    </>
  )
}

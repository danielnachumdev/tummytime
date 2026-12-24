import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  api,
  type Baby,
  type CareEvent,
  type CareEventImportResult,
  type CareStats,
  type PumpSession,
} from '../../api'
import { useRouteBaby } from '../../babies'
import { Button } from '../../components/Button'
import { JournalDayView } from './JournalDayView'
import {
  clampIsoDay,
  dayBounds,
  readJournalView,
  todayIsoDay,
  writeJournalView,
  type JournalView,
} from '../../lib/journalDay'
import { Disclosure } from '../../components/Disclosure'
import { List, ListRow } from '../../components/List'
import { TextField } from '../../components/Field'
import { errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { PageHeader } from '../../components/PageHeader'
import { LogWhenChips, QuickLogWhen } from '../../components/LogWhenChips'
import { QuickLogButtons } from '../../components/QuickLogButtons'
import { Section } from '../../components/Section'
import { SleepDayTotals } from '../../components/SleepDayTotals'
import { BottleAmountSheet } from '../../components/BottleAmountSheet'
import { FeedTimerBanner } from '../../components/FeedTimerBanner'
import { SleepTimerBanner } from '../../components/SleepTimerBanner'
import { useToast } from '../../components/Toast'
import { TummytimeTimerBanner } from '../../components/TummytimeTimerBanner'
import type { StatsWindow } from '../../lib/careActivitySeries'
import type { JournalKindFilter } from '../../lib/journalKindFilter'
import { BabyNameLabel } from '../../components/BabyNameLabel'
import { displayBabyName } from '../../lib/babyName'
import { careKindNeedsDetails, isCareKind, isFeedKind, type CareKind } from '../../lib/careKinds'
import { useBottleAmountSheet } from '../../hooks/useBottleAmountSheet'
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
  const { quickKinds, pumpingEnabled } = useFamilyCarePrefs()
  const [journalDay, setJournalDay] = useState(() => {
    const requested = searchParams.get('day')
    return requested ? clampIsoDay(requested) : todayIsoDay()
  })
  const [journalView, setJournalView] = useState<JournalView>(() => readJournalView())
  const [kindFilter, setKindFilter] = useState<JournalKindFilter>('all')
  const [dayEvents, setDayEvents] = useState<CareEvent[]>([])
  const [monthEvents, setMonthEvents] = useState<CareEvent[]>([])
  const [pumps, setPumps] = useState<PumpSession[]>([])
  const [journalNow, setJournalNow] = useState(() => new Date())

  const load = useCallback(async () => {
    try {
      const bounds = dayBounds(journalDay)
      const [b, e, s, today, dayRows, pumpRows] = await Promise.all([
        api.getBaby(id),
        api.listEvents(id),
        api.stats(id, statsWindow),
        statsWindow === 'today' ? Promise.resolve(null) : api.stats(id, 'today'),
        bounds
          ? api.listEventsInRange(id, bounds.start.toISOString(), bounds.end.toISOString())
          : Promise.resolve([] as CareEvent[]),
        pumpingEnabled ? api.listPumpSessions() : Promise.resolve([] as PumpSession[]),
      ])
      setBaby(b)
      setEvents(e)
      setDayEvents(dayRows)
      setStats(s)
      setTodayStats(today ?? s)
      setTodayStatsAt(Date.now())
      setPumps(pumpRows)
      setJournalNow(new Date())
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, statsWindow, t, journalDay, pumpingEnabled])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = window.setInterval(() => setJournalNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  function changeJournalDay(next: string) {
    const day = clampIsoDay(next)
    setJournalDay(day)
    const params = new URLSearchParams(searchParams)
    if (day === todayIsoDay()) params.delete('day')
    else params.set('day', day)
    setSearchParams(params, { replace: true })
  }

  function changeJournalView(next: JournalView) {
    setJournalView(next)
    writeJournalView(next)
  }

  async function loadCalendarMonth(year: number, month: number) {
    const start = dayBounds(
      `${year}-${String(month).padStart(2, '0')}-01`,
    )
    if (!start) return
    const endMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
    const end = dayBounds(
      `${endMonth.year}-${String(endMonth.month).padStart(2, '0')}-01`,
    )
    if (!end) return
    try {
      setMonthEvents(
        await api.listEventsInRange(id, start.start.toISOString(), end.start.toISOString()),
      )
    } catch {
      setMonthEvents([])
    }
  }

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
    feedRunningKind: feedTimer.timer?.kind ?? null,
    onStartFeedTimer: feedTimer.start,
    onStopFeedTimer: (endedAtIso) => feedTimer.stop({ endedAtIso }),
  })
  const bottleSheet = useBottleAmountSheet(id, events)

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

      <Section
        title={
          <>
            {t('quickLog')}
            <QuickLogWhen value={logWhen} />
          </>
        }
        description={t('quickLogHint')}
      >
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
            onStop={(amount, amountUnit) =>
              void feedTimer.stop({ endedAtIso: recordedAtIso, amount, amountUnit }).then((ok) => {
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
        <LogWhenChips value={logWhen} onChange={applyLogWhen} />
        <Disclosure label={t('customTime')} meta={t('customTimeMeta')} icon="clock">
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
            feedRunningKind={feedTimer.timer?.kind ?? null}
            feedElapsedSeconds={feedTimer.timer ? feedTimer.elapsedSeconds : null}
            onLog={(kind) => {
              if (careKindNeedsDetails(kind)) {
                openDetail(kind)
                return
              }
              if (kind === 'feed_bottle' && feedTimer.timer?.kind !== 'feed_bottle') {
                void bottleSheet.openSheet({ recordedAtIso })
                return
              }
              if (feedTimer.timer?.kind === 'feed_bottle' && kind === 'feed_bottle') {
                void bottleSheet.openSheet({ recordedAtIso, stopTimer: true })
                return
              }
              if (
                feedTimer.timer?.kind === 'feed_bottle' &&
                isFeedKind(kind) &&
                kind !== 'feed_bottle'
              ) {
                void bottleSheet.openSheet({
                  recordedAtIso,
                  stopTimer: true,
                  switchAfter: { kind, recordedAtIso },
                })
                return
              }
              void log(kind, recordedAtIso).then((ok) => {
                if (ok) resetCustomTime()
              })
            }}
          />
        )}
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

      <Section title={t('timeline')} icon="clock" description={t('journalDayHint')}>
        <JournalDayView
          events={dayEvents}
          day={journalDay}
          view={journalView}
          now={journalNow}
          openEventIds={
            new Set(
              [sleepTimer.timer?.sleep_event_id, feedTimer.timer?.feed_event_id].filter(
                (value): value is number => value != null,
              ),
            )
          }
          tummyTimer={tummyTimer.timer}
          pumpingEnabled={pumpingEnabled}
          pumps={pumps}
          monthEvents={monthEvents}
          kindFilter={kindFilter}
          onDayChange={changeJournalDay}
          onViewChange={changeJournalView}
          onKindFilterChange={setKindFilter}
          onCalendarOpen={(year, month) => void loadCalendarMonth(year, month)}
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
            kindFilter={kindFilter}
            onKindFilter={setKindFilter}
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
      {bottleSheet.open && (
        <BottleAmountSheet
          initialAmount={bottleSheet.amount}
          unit={bottleSheet.unit}
          onClose={bottleSheet.close}
          onSave={async (amount, unit) => {
            if (bottleSheet.stopTimer) {
              const ok = await feedTimer.stop({
                endedAtIso: bottleSheet.recordedAtIso,
                amount,
                amountUnit: unit,
              })
              if (!ok) return
              const next = bottleSheet.switchAfter
              bottleSheet.close()
              resetCustomTime()
              if (next) await feedTimer.start(next.kind, next.recordedAtIso)
              return
            }
            const ok = await log('feed_bottle', bottleSheet.recordedAtIso, {
              amount,
              amount_unit: unit,
            })
            if (ok) {
              bottleSheet.close()
              resetCustomTime()
            }
          }}
        />
      )}
    </>
  )
}

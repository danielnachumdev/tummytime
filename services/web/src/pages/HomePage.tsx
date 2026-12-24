import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type CareNudge, type CareStats, type Celebration, type Tip } from '../api'
import type { TFunction } from 'i18next'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { Button, ButtonLink } from '../components/Button'
import { Carousel, type CarouselSlide } from '../components/Carousel'
import { EmptyState, LoadingState, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { LogWhenChips, QuickLogWhen } from '../components/LogWhenChips'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { CareStatusRow } from '../components/CareStatusRow'
import { BottleAmountSheet } from '../components/BottleAmountSheet'
import { FeedTimerBanner } from '../components/FeedTimerBanner'
import { SleepTimerBanner } from '../components/SleepTimerBanner'
import { TipCard } from '../components/TipCard'
import { TummytimeTimerBanner } from '../components/TummytimeTimerBanner'
import { displayBabyName, hebrewBabyNameClass } from '../lib/babyName'
import { celebrationTitle } from '../lib/celebrations'
import { careKindNeedsDetails, isFeedKind, type CareKind } from '../lib/careKinds'
import { useBottleAmountSheet } from '../hooks/useBottleAmountSheet'
import { formatAge } from '../lib/format'
import { useFamilyCarePrefs } from '../hooks/useFamilyQuickActions'
import { useFeedTimer } from '../hooks/useFeedTimer'
import { useQuickLog } from '../hooks/useQuickLog'
import { useQuickLogShortcut } from '../hooks/useQuickLogShortcut'
import { useSleepTimer } from '../hooks/useSleepTimer'
import { useTummytimeTimer } from '../hooks/useTummytimeTimer'
import { LOG_WHEN_NOW, logWhenToIso, type LogWhen } from '../lib/logWhen'
import './HomePage.css'

const NUDGE_DISMISS_KEY = 'tummytime.nudgeDismiss'
const CELEBRATION_DISMISS_KEY = 'tummytime.celebrationDismiss'

function greetingKey(): string {
  const hour = new Date().getHours()
  if (hour < 5) return 'greetingNight'
  if (hour < 12) return 'greetingMorning'
  if (hour < 18) return 'greetingAfternoon'
  return 'greetingEvening'
}

export function HomePage() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { loading, selected } = useBabies()
  const [stats, setStats] = useState<CareStats | null>(null)
  const [statsLoadedAt, setStatsLoadedAt] = useState(0)
  const [tip, setTip] = useState<Tip | null>(null)
  const [nudges, setNudges] = useState<CareNudge[]>([])
  const [celebrations, setCelebrations] = useState<Celebration[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed(NUDGE_DISMISS_KEY))
  const [dismissedCelebrations, setDismissedCelebrations] = useState<Set<string>>(() =>
    readDismissed(CELEBRATION_DISMISS_KEY),
  )
  const babyId = selected?.id

  const loadStats = useCallback(async () => {
    if (!babyId) return
    setStats(await api.stats(babyId, 'today'))
    setStatsLoadedAt(Date.now())
  }, [babyId])

  useEffect(() => {
    setStats(null)
    setTip(null)
    if (!babyId) return
    void loadStats().catch(() => setStats(null))
    void api
      .todayTip(babyId, i18n.language)
      .then(setTip)
      .catch(() => setTip(null))
  }, [babyId, i18n.language, loadStats])

  useEffect(() => {
    setCelebrations([])
    if (!babyId) return
    let cancelled = false
    void api
      .listCelebrations(babyId)
      .then((rows) => {
        if (!cancelled) setCelebrations(rows)
      })
      .catch(() => {
        if (!cancelled) setCelebrations([])
      })
    return () => {
      cancelled = true
    }
  }, [babyId, i18n.language])

  useEffect(() => {
    let cancelled = false
    void api
      .listNudges()
      .then((res) => {
        if (!cancelled) setNudges(res.nudges)
      })
      .catch(() => {
        if (!cancelled) setNudges([])
      })
    return () => {
      cancelled = true
    }
  }, [
    babyId,
    i18n.language,
    user?.preferences?.locale,
    user?.preferences?.nudges_enabled,
    user?.preferences?.nudges_in_app,
  ])

  function dismissNudge(key: string) {
    setDismissed((prev) => rememberDismissed(NUDGE_DISMISS_KEY, prev, key))
  }

  function dismissCelebration(key: string) {
    setDismissedCelebrations((prev) => rememberDismissed(CELEBRATION_DISMISS_KEY, prev, key))
  }

  const visibleNudges = nudges.filter((n) => !dismissed.has(n.key))
  const visibleCelebrations = celebrations.filter(
    (row) => !dismissedCelebrations.has(`${row.baby_id}:${row.key}`),
  )

  const navigate = useNavigate()
  const { quickKinds, pumpingEnabled } = useFamilyCarePrefs()
  const tummyTimer = useTummytimeTimer(babyId, loadStats)
  const sleepTimer = useSleepTimer(babyId, loadStats)
  const reloadCare = useCallback(async () => {
    await loadStats()
    await sleepTimer.refresh()
  }, [loadStats, sleepTimer.refresh])
  const feedTimer = useFeedTimer(babyId, reloadCare)
  const [logWhen, setLogWhen] = useState<LogWhen>(LOG_WHEN_NOW)
  const { busyKind, log } = useQuickLog(babyId, reloadCare, {
    onStartTummytimeTimer: tummyTimer.start,
    onStartSleepTimer: sleepTimer.start,
    onStopSleepTimer: sleepTimer.stop,
    sleepRunning: sleepTimer.timer != null,
    feedRunningKind: feedTimer.timer?.kind ?? null,
    onStartFeedTimer: feedTimer.start,
    onStopFeedTimer: (endedAtIso) => feedTimer.stop({ endedAtIso }),
  })
  const bottleSheet = useBottleAmountSheet(babyId)

  function quickLogKind(kind: CareKind) {
    if (careKindNeedsDetails(kind) && babyId) {
      navigate(`/babies/${babyId}/log?detail=${kind}`)
      return
    }
    if (kind === 'feed_bottle' && feedTimer.timer?.kind !== 'feed_bottle') {
      void bottleSheet.openSheet({ recordedAtIso: logWhenToIso(logWhen) })
      return
    }
    if (feedTimer.timer?.kind === 'feed_bottle' && kind === 'feed_bottle') {
      void bottleSheet.openSheet({ recordedAtIso: logWhenToIso(logWhen), stopTimer: true })
      return
    }
    if (
      feedTimer.timer?.kind === 'feed_bottle' &&
      isFeedKind(kind) &&
      kind !== 'feed_bottle'
    ) {
      void bottleSheet.openSheet({
        recordedAtIso: logWhenToIso(logWhen),
        stopTimer: true,
        switchAfter: { kind, recordedAtIso: logWhenToIso(logWhen) },
      })
      return
    }
    void log(kind, logWhenToIso(logWhen)).then((ok) => {
      if (ok) setLogWhen(LOG_WHEN_NOW)
    })
  }

  useQuickLogShortcut(babyId, !loading, (kind) => {
    quickLogKind(kind)
  })

  const greeting = t(greetingKey(), { name: user?.display_name ?? '' })

  if (loading) return <LoadingState />

  if (!selected) {
    return (
      <>
        <PageHeader eyebrow={greeting} title={t('welcomeTitle')} subtitle={t('tagline')} />
        <EmptyState
          icon="baby"
          title={t('noBabiesTitle')}
          body={t('noBabies')}
          action={
            <ButtonLink to="/settings#family-babies" variant="primary" icon="plus">
              {t('addBaby')}
            </ButtonLink>
          }
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={greeting}
        title={displayBabyName(selected, i18n.language)}
        titleClassName={hebrewBabyNameClass(displayBabyName(selected, i18n.language))}
        subtitle={formatAge(selected.age_days, t)}
        leading={
          <BabyAvatar
            name={displayBabyName(selected, i18n.language)}
            sex={selected.sex}
            avatarUrl={selected.avatar_url}
            size="lg"
          />
        }
      />

      <CareStatusRow
        babyId={selected.id}
        sex={selected.sex}
        stats={stats}
        sleepTimer={sleepTimer.timer}
        statsLoadedAt={statsLoadedAt}
      />

      <Section
        className="home-quick-log"
        title={
          <>
            {t('quickLog')}
            <QuickLogWhen value={logWhen} />
          </>
        }
        description={t('quickLogHint')}
        action={
          <ButtonLink
            to={`/babies/${selected.id}/log`}
            variant="primary"
            size="sm"
            icon="clock"
            iconEnd="chevronRight"
          >
            {t('openLog')}
          </ButtonLink>
        }
      >
        {sleepTimer.timer && (
          <SleepTimerBanner
            timer={sleepTimer.timer}
            elapsedSeconds={sleepTimer.elapsedSeconds}
            busy={sleepTimer.busy}
            onWake={() =>
              void sleepTimer.stop(logWhenToIso(logWhen)).then((ok) => {
                if (ok) setLogWhen(LOG_WHEN_NOW)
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
              void feedTimer.stop({ endedAtIso: logWhenToIso(logWhen), amount, amountUnit }).then((ok) => {
                if (ok) setLogWhen(LOG_WHEN_NOW)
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
        <LogWhenChips value={logWhen} onChange={setLogWhen} />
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
            tummytimeElapsedSeconds={tummyTimer.timer ? tummyTimer.elapsedSeconds : null}
            sleepElapsedSeconds={sleepTimer.timer ? sleepTimer.elapsedSeconds : null}
            feedRunningKind={feedTimer.timer?.kind ?? null}
            feedElapsedSeconds={feedTimer.timer ? feedTimer.elapsedSeconds : null}
            onLog={quickLogKind}
          />
        )}
        {pumpingEnabled && (
          <div className="home-pump">
            <List>
              <ListRow title={t('pumpTitle')} meta={t('pumpHint')} icon="drop" to="/pump" />
            </List>
          </div>
        )}
      </Section>

      <HomeNoticesCarousel
        celebrations={visibleCelebrations}
        nudges={visibleNudges}
        tip={tip}
        babyName={displayBabyName(selected, i18n.language)}
        t={t}
        onDismissCelebration={dismissCelebration}
        onDismissNudge={dismissNudge}
      />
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
              setLogWhen(LOG_WHEN_NOW)
              if (next) await feedTimer.start(next.kind, next.recordedAtIso)
              return
            }
            const ok = await log('feed_bottle', bottleSheet.recordedAtIso, {
              amount,
              amount_unit: unit,
            })
            if (ok) {
              bottleSheet.close()
              setLogWhen(LOG_WHEN_NOW)
            }
          }}
        />
      )}
    </>
  )
}

function HomeNoticesCarousel({
  celebrations,
  nudges,
  tip,
  babyName,
  t,
  onDismissCelebration,
  onDismissNudge,
}: {
  celebrations: Celebration[]
  nudges: CareNudge[]
  tip: Tip | null
  babyName: string
  t: TFunction
  onDismissCelebration: (key: string) => void
  onDismissNudge: (key: string) => void
}) {
  const slides: CarouselSlide[] = [
    ...celebrations.map((row) => ({
      id: `celebration:${row.baby_id}:${row.key}`,
      label: t('homeNoticeCelebration'),
      content: (
        <div className="home-notice-slide">
          <p className="home-notice-type">{t('homeNoticeCelebration')}</p>
          <Notice tone="success" title={celebrationTitle(t, row.key, babyName)}>
            <p>{t('celebrationBody')}</p>
            <p className="form-actions">
              <ButtonLink to={row.url} variant="secondary" size="sm">
                {t('celebrationOpen')}
              </ButtonLink>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDismissCelebration(`${row.baby_id}:${row.key}`)}
              >
                {t('dismiss')}
              </Button>
            </p>
          </Notice>
        </div>
      ),
    })),
    ...nudges.map((nudge) => ({
      id: `nudge:${nudge.key}`,
      label: t('homeNoticeReminder'),
      content: (
        <div className="home-notice-slide">
          <p className="home-notice-type">{t('homeNoticeReminder')}</p>
          <Notice tone="info" title={nudge.title}>
            <p>{nudge.body}</p>
            <p className="form-actions">
              <ButtonLink to={nudge.url} variant="secondary" size="sm">
                {t('careNudgeOpen')}
              </ButtonLink>
              <Button variant="ghost" size="sm" onClick={() => onDismissNudge(nudge.key)}>
                {t('dismiss')}
              </Button>
            </p>
          </Notice>
        </div>
      ),
    })),
    ...(tip
      ? [
          {
            id: 'tip',
            label: t('todayTip'),
            content: <TipCard tip={tip} label={t('todayTip')} />,
          },
        ]
      : []),
  ]
  if (slides.length === 0) return null
  return (
    <Carousel
      slides={slides}
      label={t('homeNotices')}
      prevLabel={t('carouselPrev')}
      nextLabel={t('carouselNext')}
      goToLabel={(n) => t('carouselGoTo', { n })}
      statusLabel={(slideLabel, current, total) =>
        t('carouselStatus', { label: slideLabel, current, total })
      }
    />
  )
}

function readDismissed(storageKey: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(storageKey)
    const parsed = raw ? (JSON.parse(raw) as string[]) : []
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function rememberDismissed(storageKey: string, prev: Set<string>, key: string): Set<string> {
  const next = new Set(prev)
  next.add(key)
  try {
    sessionStorage.setItem(storageKey, JSON.stringify([...next]))
  } catch {
    /* ignore */
  }
  return next
}

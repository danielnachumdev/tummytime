import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type CareNudge, type CareStats, type Celebration, type Tip } from '../api'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { AddBabyForm } from '../components/AddBabyForm'
import { Badge } from '../components/Badge'
import { BabyAvatar } from '../components/BabyAvatar'
import { Button, ButtonLink } from '../components/Button'
import { Disclosure } from '../components/Disclosure'
import { EmptyState, LoadingState, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { LogWhenChips } from '../components/LogWhenChips'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { SleepDayTotals } from '../components/SleepDayTotals'
import { FeedTimerBanner } from '../components/FeedTimerBanner'
import { SleepTimerBanner } from '../components/SleepTimerBanner'
import { TipCard } from '../components/TipCard'
import { TummytimeTimerBanner } from '../components/TummytimeTimerBanner'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { displayBabyName, hebrewBabyNameClass } from '../lib/babyName'
import { celebrationTitle } from '../lib/celebrations'
import { careKindNeedsDetails } from '../lib/careKinds'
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
  const { babies, loading, selected, select, refresh } = useBabies()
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
  const { quickKinds, feedLogging, pumpingEnabled } = useFamilyCarePrefs()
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
    feedLogging,
    feedRunningKind: feedTimer.timer?.kind ?? null,
    onStartFeedTimer: feedTimer.start,
    onStopFeedTimer: (endedAtIso) => feedTimer.stop({ endedAtIso }),
  })
  useQuickLogShortcut(babyId, !loading, (kind) => {
    void log(kind)
  })

  const greeting = t(greetingKey(), { name: user?.display_name ?? '' })

  if (loading) return <LoadingState />

  if (!selected) {
    return (
      <>
        <PageHeader eyebrow={greeting} title={t('welcomeTitle')} subtitle={t('tagline')} />
        <EmptyState icon="baby" title={t('noBabiesTitle')} body={t('noBabies')} />
        <Section title={t('addBaby')} icon="plus" variant="raised">
          <AddBabyForm
            onCreated={async (baby) => {
              await refresh()
              select(baby.id)
            }}
          />
        </Section>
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
        actions={
          <ButtonLink to={`/babies/${selected.id}/log`} variant="primary" icon="clock" iconEnd="chevronRight">
            {t('openLog')}
          </ButtonLink>
        }
      />

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        <SleepDayTotals
          stats={stats}
          sleeping={sleepTimer.timer != null}
          statsLoadedAt={statsLoadedAt}
        />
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
            onStop={(amount) =>
              void feedTimer.stop({ endedAtIso: logWhenToIso(logWhen), amount }).then((ok) => {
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
            feedTimerMode={feedLogging === 'timer'}
            feedRunningKind={feedTimer.timer?.kind ?? null}
            feedElapsedSeconds={feedTimer.timer ? feedTimer.elapsedSeconds : null}
            onLog={(kind) => {
              if (careKindNeedsDetails(kind) && babyId) {
                navigate(`/babies/${babyId}/log?detail=${kind}`)
                return
              }
              void log(kind, logWhenToIso(logWhen)).then((ok) => {
                if (ok) setLogWhen(LOG_WHEN_NOW)
              })
            }}
          />
        )}
        <LogWhenChips value={logWhen} onChange={setLogWhen} />
        {pumpingEnabled && (
          <div className="home-pump">
            <List>
              <ListRow title={t('pumpTitle')} meta={t('pumpHint')} icon="drop" to="/pump" />
            </List>
          </div>
        )}
      </Section>

      <Section title={t('homePlaces')} description={t('homePlacesHint')}>
        <List>
          <ListRow title={t('navLog')} icon="clock" to={`/babies/${selected.id}/log`} />
          <ListRow title={t('navMemories')} icon="book" to={`/babies/${selected.id}/memories`} />
          <ListRow title={t('navActivities')} icon="calendar" to="/activities" />
        </List>
      </Section>

      {visibleCelebrations.length > 0 && selected && (
        <Section title={t('celebrations')} icon="star" description={t('celebrationsHomeHint')}>
          {visibleCelebrations.map((row) => (
            <Notice
              key={row.key}
              tone="success"
              title={celebrationTitle(t, row.key, displayBabyName(selected, i18n.language))}
            >
              <p>{t('celebrationBody')}</p>
              <p className="form-actions">
                <ButtonLink to={row.url} variant="secondary" size="sm">
                  {t('celebrationOpen')}
                </ButtonLink>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => dismissCelebration(`${row.baby_id}:${row.key}`)}
                >
                  {t('dismiss')}
                </Button>
              </p>
            </Notice>
          ))}
        </Section>
      )}

      {visibleNudges.length > 0 && (
        <Section title={t('careNudges')} icon="bell" description={t('careNudgesHomeHint')}>
          {visibleNudges.map((nudge) => (
            <Notice key={nudge.key} tone="info" title={nudge.title}>
              <p>{nudge.body}</p>
              <p className="form-actions">
                <ButtonLink to={nudge.url} variant="secondary" size="sm">
                  {t('careNudgeOpen')}
                </ButtonLink>
                <Button variant="ghost" size="sm" onClick={() => dismissNudge(nudge.key)}>
                  {t('dismiss')}
                </Button>
              </p>
            </Notice>
          ))}
        </Section>
      )}

      {tip && (
        <Section title={t('todayTip')} icon="bulb">
          <TipCard tip={tip} />
        </Section>
      )}

      <Section
        title={t('babies')}
        icon="baby"
        action={<Badge>{babies.length}</Badge>}
      >
        <List>
          {babies.map((b) => (
            <ListRow
              key={b.id}
              leading={
                <BabyAvatar
                  name={displayBabyName(b, i18n.language)}
                  sex={b.sex}
                  avatarUrl={b.avatar_url}
                  size="sm"
                />
              }
              tone={b.id === selected.id ? 'brand' : undefined}
              title={<BabyNameLabel name={displayBabyName(b, i18n.language)} />}
              meta={formatAge(b.age_days, t)}
              to={`/babies/${b.id}`}
              trailing={
                <ButtonLink to={`/babies/${b.id}/log`} size="sm" variant="ghost" icon="clock">
                  {t('navLog')}
                </ButtonLink>
              }
            />
          ))}
        </List>
        <Disclosure label={t('addBaby')}>
          <AddBabyForm
            onCreated={async (baby) => {
              await refresh()
              select(baby.id)
            }}
          />
        </Disclosure>
      </Section>
    </>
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

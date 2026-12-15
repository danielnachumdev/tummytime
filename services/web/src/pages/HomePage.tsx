import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type CareStats, type Tip } from '../api'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { AddBabyForm } from '../components/AddBabyForm'
import { Badge } from '../components/Badge'
import { BabyAvatar } from '../components/BabyAvatar'
import { ButtonLink } from '../components/Button'
import { Disclosure } from '../components/Disclosure'
import { EmptyState, LoadingState } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { QuickLogButtons } from '../components/QuickLogButtons'
import { Section } from '../components/Section'
import { TipCard } from '../components/TipCard'
import { formatAge } from '../lib/format'
import { useQuickLog } from '../lib/useQuickLog'
import { useQuickLogShortcut } from '../lib/useQuickLogShortcut'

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
  const [tip, setTip] = useState<Tip | null>(null)
  const babyId = selected?.id

  const loadStats = useCallback(async () => {
    if (!babyId) return
    setStats(await api.stats(babyId, 'today'))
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

  const { busyKind, log } = useQuickLog(babyId, loadStats)
  useQuickLogShortcut(babyId, !loading, log)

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
        title={selected.name}
        subtitle={formatAge(selected.age_days, t)}
        leading={
          <BabyAvatar
            name={selected.name}
            sex={selected.sex}
            avatarUrl={selected.avatar_url}
            size="lg"
          />
        }
        actions={
          <ButtonLink to={`/babies/${selected.id}/log`} variant="secondary" iconEnd="chevronRight">
            {t('openLog')}
          </ButtonLink>
        }
      />

      <Section title={t('quickLog')} description={t('quickLogHint')}>
        <QuickLogButtons stats={stats} busyKind={busyKind} onLog={(kind) => void log(kind)} />
      </Section>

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
                <BabyAvatar name={b.name} sex={b.sex} avatarUrl={b.avatar_url} size="sm" />
              }
              tone={b.id === selected.id ? 'brand' : undefined}
              title={b.name}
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

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Tip } from '../api'
import { useBabies } from '../babies'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { EmptyState, LoadingState } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { TipCard } from '../components/TipCard'
import { displayBabyName } from '../lib/babyName'
import { formatAge } from '../lib/format'
import { ExercisesSection } from './baby-detail/ExercisesSection'

export function ActivitiesPage() {
  const { t, i18n } = useTranslation()
  const { selected, loading } = useBabies()
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    setTip(null)
    if (!selected) return
    let cancelled = false
    void api
      .todayTip(selected.id, i18n.language)
      .then((row) => {
        if (!cancelled) setTip(row)
      })
      .catch(() => {
        if (!cancelled) setTip(null)
      })
    return () => {
      cancelled = true
    }
  }, [selected, i18n.language])

  if (loading) return <LoadingState />

  if (!selected) {
    return (
      <>
        <PageHeader title={t('navActivities')} subtitle={t('activitiesHint')} />
        <EmptyState icon="baby" title={t('noBabiesTitle')} body={t('noBabies')} />
      </>
    )
  }

  const name = displayBabyName(selected, i18n.language)

  return (
    <>
      <PageHeader
        eyebrow={<BabyNameLabel name={name} />}
        title={t('navActivities')}
        subtitle={formatAge(selected.age_days, t)}
      />

      <Section title={t('activitiesToday')} description={t('activitiesHint')}>
        <List>
          <ListRow
            title={t('destRoutine')}
            icon="calendar"
            to={`/babies/${selected.id}/routine`}
          />
          <ListRow
            title={t('destExercises')}
            meta={t('exercisesHint')}
            icon="baby"
            to={`/babies/${selected.id}/exercises`}
          />
          <ListRow title={t('music')} meta={t('musicSubtitle')} icon="music" to="/music" />
        </List>
      </Section>

      <ExercisesSection babyId={selected.id} ageDays={selected.age_days} />

      <Section title={t('tips')} icon="bulb" description={t('tipsHint')}>
        {tip ? (
          <TipCard tip={tip} label={t('todayTip')} />
        ) : (
          <EmptyState icon="bulb" title={t('tipsEmptyTitle')} body={t('tipsEmptyBody')} />
        )}
      </Section>
    </>
  )
}

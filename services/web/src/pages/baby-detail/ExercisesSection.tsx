import { useTranslation } from 'react-i18next'
import { ButtonLink } from '../../components/Button'
import { ExerciseCard } from '../../components/ExerciseCard'
import { EmptyState, Notice } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { exercisesForAge } from '../../lib/babyExercises'
import { ageBandFor } from './catalogLabels'
import './ExercisesSection.css'

type Props = {
  babyId: number
  ageDays: number
}

export function ExercisesSection({ babyId, ageDays }: Props) {
  const { t } = useTranslation()
  const exercises = exercisesForAge(ageDays)
  const band = ageBandFor(ageDays)

  return (
    <Section
      title={t('exercisesTitle')}
      icon="baby"
      id="exercises"
      description={t('exercisesHint')}
      action={
        <ButtonLink to={`/babies/${babyId}/exercises`} variant="secondary" size="sm" icon="baby">
          {t('exercisesSeeAll')}
        </ButtonLink>
      }
    >
      <p className="exercises-band">{t('exercisesAgeBand', { band: t(band.labelKey) })}</p>
      <Notice tone="info" title={t('exercisesDisclaimerTitle')}>
        {t('exercisesDisclaimer')}
      </Notice>
      {exercises.length === 0 ? (
        <EmptyState icon="baby" title={t('exercisesEmptyTitle')} body={t('exercisesEmptyBody')} />
      ) : (
        <div className="exercises-grid">
          {exercises.map((exercise) => (
            <ExerciseCard key={exercise.key} exercise={exercise} />
          ))}
        </div>
      )}
    </Section>
  )
}

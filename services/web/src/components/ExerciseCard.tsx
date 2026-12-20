import { useTranslation } from 'react-i18next'
import type { BabyExercise } from '../lib/babyExercises'
import { ExerciseInfographic } from './ExerciseInfographic'
import './ExerciseCard.css'

type Props = {
  exercise: BabyExercise
}

export function ExerciseCard({ exercise }: Props) {
  const { t } = useTranslation()
  const title = t(exercise.titleKey)

  return (
    <article className="exercise-card">
      <ExerciseInfographic id={exercise.infographic} />
      <div className="exercise-card-body">
        <header className="exercise-card-header">
          <h3>{title}</h3>
          <p className="exercise-card-time">
            {t('exercisesMinutes', { min: exercise.minutesMin, max: exercise.minutesMax })}
          </p>
        </header>
        <p className="exercise-card-summary">{t(exercise.summaryKey)}</p>
        <p className="exercise-card-how">{t('exercisesHowTo')}</p>
        <ol className="exercise-card-steps">
          {exercise.stepKeys.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
      </div>
    </article>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby } from '../api'
import { useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { ExerciseCard } from '../components/ExerciseCard'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { exerciseBandKey, exercisesForBand } from '../lib/babyExercises'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { displayBabyName } from '../lib/babyName'
import { formatAge } from '../lib/format'
import { AGE_BANDS } from './baby-detail/catalogLabels'
import './BabyExercisesPage.css'

export function BabyExercisesPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const [baby, setBaby] = useState<Baby | null>(null)
  const [error, setError] = useState('')
  const [bandKey, setBandKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .getBaby(id)
      .then((row) => {
        if (cancelled) return
        setBaby(row)
        setBandKey(exerciseBandKey(row.age_days))
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t])

  const selectedBand = bandKey ?? (baby ? exerciseBandKey(baby.age_days) : '0_3')
  const exercises = useMemo(() => exercisesForBand(selectedBand), [selectedBand])
  const band = AGE_BANDS.find((item) => item.key === selectedBand) ?? AGE_BANDS[0]!

  if (error && !baby) {
    return (
      <>
        <PageHeader eyebrow={t('exercisesEyebrow')} title={t('exercisesTitle')} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!baby) return <LoadingState />

  return (
    <div className="exercises-page">
      <PageHeader
        eyebrow={t('exercisesEyebrow')}
        title={t('exercisesTitle')}
        subtitle={
          <>
            <BabyNameLabel name={displayBabyName(baby, i18n.language)} />
            {` · ${formatAge(baby.age_days, t)}`}
          </>
        }
        leading={
          <BabyAvatar
            name={displayBabyName(baby, i18n.language)}
            sex={baby.sex}
            avatarUrl={baby.avatar_url}
            size="lg"
          />
        }
        backTo={`/babies/${id}`}
      />

      {error && <Notice tone="error">{error}</Notice>}

      <Notice tone="info" title={t('exercisesDisclaimerTitle')}>
        {t('exercisesDisclaimer')}
      </Notice>

      <div className="exercises-bands" role="tablist" aria-label={t('exercisesBandPicker')}>
        {AGE_BANDS.map((item) => {
          const selected = item.key === selectedBand
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              className={selected ? 'exercises-band-chip is-active' : 'exercises-band-chip'}
              onClick={() => setBandKey(item.key)}
            >
              {t(item.labelKey)}
            </button>
          )
        })}
      </div>

      <p className="exercises-page-band">{t('exercisesAgeBand', { band: t(band.labelKey) })}</p>

      {exercises.length === 0 ? (
        <EmptyState icon="baby" title={t('exercisesEmptyTitle')} body={t('exercisesEmptyBody')} />
      ) : (
        <div className="exercises-page-grid">
          {exercises.map((exercise) => (
            <ExerciseCard key={exercise.key} exercise={exercise} />
          ))}
        </div>
      )}
    </div>
  )
}

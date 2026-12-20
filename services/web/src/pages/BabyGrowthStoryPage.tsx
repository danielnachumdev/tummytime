import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Measurement } from '../api'
import { useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { GrowthStoryChart } from '../components/GrowthStoryChart'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { displayBabyName } from '../lib/babyName'
import { formatDate } from '../lib/format'
import { buildGrowthStory } from '../lib/growthStory'
import './BabyGrowthStoryPage.css'

function GrowthStoryArrow() {
  return (
    <span className="growth-story-arrow" aria-hidden="true">
      <Icon name="arrowRight" size={22} />
    </span>
  )
}

export function BabyGrowthStoryPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const lang = i18n.language
  const [baby, setBaby] = useState<Baby | null>(null)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getBaby(id), api.listMeasurements(id)])
      .then(([b, ms]) => {
        if (cancelled) return
        setBaby(b)
        setMeasurements(ms)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t])

  const story = useMemo(
    () => (baby ? buildGrowthStory(baby, measurements) : null),
    [baby, measurements],
  )

  if (error) {
    return (
      <>
        <PageHeader eyebrow={t('growthStoryEyebrow')} title={t('growthStoryTitle')} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!baby || !story) return <LoadingState />

  return (
    <div className="growth-story">
      <PageHeader
        eyebrow={t('growthStoryEyebrow')}
        title={t('growthStoryTitle')}
        subtitle={<BabyNameLabel name={displayBabyName(baby, lang)} />}
        leading={
          <BabyAvatar
            name={displayBabyName(baby, lang)}
            sex={baby.sex}
            avatarUrl={baby.avatar_url}
            size="lg"
          />
        }
        backTo={`/babies/${id}`}
      />

      {!story.enough ? (
        <EmptyState
          icon="sprout"
          title={t('growthStoryEmptyTitle')}
          body={t('growthStoryEmptyBody')}
          action={
            <ButtonLink to={`/babies/${id}#growth`} variant="primary" icon="scale">
              {t('growth')}
            </ButtonLink>
          }
        />
      ) : (
        <div className="growth-story-reel">
          <section className="growth-story-card">
            <p className="growth-story-kicker">{t('growthStoryCoverKicker')}</p>
            <h2 className="growth-story-heading">
              {t('growthStoryCoverTitle', { name: displayBabyName(baby, lang) })}
            </h2>
            {story.rangeStart && story.rangeEnd && (
              <p className="growth-story-body">
                {t('growthStoryCoverRange', {
                  from: formatDate(story.rangeStart, lang),
                  to: formatDate(story.rangeEnd, lang),
                })}
              </p>
            )}
          </section>

          {story.weight && (
            <section className="growth-story-card">
              <p className="growth-story-kicker">{t('weight')}</p>
              <p className="growth-story-stat">
                <span>{story.weight.startValue}</span>
                <GrowthStoryArrow />
                <span>{story.weight.endValue}</span>
                <span className="growth-story-unit">{t('unitKg')}</span>
              </p>
              <p className="growth-story-body">{t('growthStoryWeightBody')}</p>
              <GrowthStoryChart
                points={story.weightPoints}
                unit={t('unitKg')}
                ariaLabel={t('growthStoryWeightChartAria')}
                language={lang}
              />
              {(story.weight.startPercentile != null || story.weight.endPercentile != null) && (
                <p className="growth-story-meta">
                  {t('growthStoryPercentileSoftLead')}{' '}
                  {story.weight.startPercentile != null
                    ? Math.round(story.weight.startPercentile)
                    : '—'}
                  <GrowthStoryArrow />
                  {story.weight.endPercentile != null ? Math.round(story.weight.endPercentile) : '—'}
                </p>
              )}
            </section>
          )}

          {story.height && (
            <section className="growth-story-card">
              <p className="growth-story-kicker">{t('height')}</p>
              <p className="growth-story-stat">
                <span>{story.height.startValue}</span>
                <GrowthStoryArrow />
                <span>{story.height.endValue}</span>
                <span className="growth-story-unit">{t('unitCm')}</span>
              </p>
              <p className="growth-story-body">{t('growthStoryHeightBody')}</p>
              <GrowthStoryChart
                points={story.heightPoints}
                unit={t('unitCm')}
                ariaLabel={t('growthStoryHeightChartAria')}
                language={lang}
              />
            </section>
          )}

          {story.daysSinceLast != null && (
            <section className="growth-story-card">
              <p className="growth-story-kicker">{t('growthStorySinceKicker')}</p>
              <p className="growth-story-stat">{story.daysSinceLast}</p>
              <p className="growth-story-body">{t('growthStorySinceBody')}</p>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

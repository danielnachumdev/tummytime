import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Measurement } from '../api'
import { useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { formatDate } from '../lib/format'
import { buildGrowthStory } from '../lib/growthStory'
import './BabyGrowthStoryPage.css'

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
        subtitle={baby.name}
        leading={<BabyAvatar name={baby.name} sex={baby.sex} avatarUrl={baby.avatar_url} size="lg" />}
        actions={
          <ButtonLink to={`/babies/${id}`} variant="secondary" size="sm" icon="arrowLeft">
            {t('back')}
          </ButtonLink>
        }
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
            <h2 className="growth-story-heading">{t('growthStoryCoverTitle', { name: baby.name })}</h2>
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
                {story.weight.startValue}
                <span className="growth-story-arrow">→</span>
                {story.weight.endValue}
                <span className="growth-story-unit">{t('unitKg')}</span>
              </p>
              <p className="growth-story-body">{t('growthStoryWeightBody')}</p>
              {(story.weight.startPercentile != null || story.weight.endPercentile != null) && (
                <p className="growth-story-meta">
                  {t('growthStoryPercentileSoft', {
                    from:
                      story.weight.startPercentile != null
                        ? Math.round(story.weight.startPercentile)
                        : '—',
                    to:
                      story.weight.endPercentile != null
                        ? Math.round(story.weight.endPercentile)
                        : '—',
                  })}
                </p>
              )}
            </section>
          )}

          {story.height && (
            <section className="growth-story-card">
              <p className="growth-story-kicker">{t('height')}</p>
              <p className="growth-story-stat">
                {story.height.startValue}
                <span className="growth-story-arrow">→</span>
                {story.height.endValue}
                <span className="growth-story-unit">{t('unitCm')}</span>
              </p>
              <p className="growth-story-body">{t('growthStoryHeightBody')}</p>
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

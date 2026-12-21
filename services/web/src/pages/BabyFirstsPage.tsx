import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../api'
import { useRouteBaby } from '../babies'
import { ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { StoryReel } from '../components/StoryReel'
import { BabyNameLabel } from '../components/BabyNameLabel'
import { displayBabyName } from '../lib/babyName'
import { formatDate } from '../lib/format'
import { buildFirstsSlides } from '../lib/firstsReel'
import './BabyFirstsPage.css'

export function BabyFirstsPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const lang = i18n.language
  const [baby, setBaby] = useState<Baby | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.getBaby(id), api.listMilestones(id)])
      .then(([b, ms]) => {
        if (cancelled) return
        setBaby(b)
        setMilestones(ms)
        setError('')
        setIndex(0)
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t])

  const slides = useMemo(() => buildFirstsSlides(milestones), [milestones])
  const total = slides.length
  const current = total ? Math.min(index, total - 1) : 0

  if (error) {
    return (
      <>
        <PageHeader eyebrow={t('firstsEyebrow')} title={t('firstsTitle')} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!baby) return <LoadingState />

  return (
    <div className="firsts">
      <PageHeader
        eyebrow={t('firstsEyebrow')}
        title={t('firstsTitle')}
        subtitle={<BabyNameLabel name={displayBabyName(baby, lang)} />}
        backTo={`/babies/${id}/memories`}
      />

      {total === 0 ? (
        <EmptyState
          icon="star"
          title={t('firstsEmptyTitle')}
          body={t('firstsEmptyBody')}
          action={
            <ButtonLink to={`/babies/${id}/memories#milestones`} variant="primary" icon="star">
              {t('milestones')}
            </ButtonLink>
          }
        />
      ) : (
        <StoryReel
          className="firsts-reel"
          count={total}
          index={current}
          onIndexChange={setIndex}
          label={t('firstsStoryLabel')}
        >
          <div className="firsts-slides">
            {slides.map((s, i) => (
              <div
                key={s.id}
                className={[
                  'firsts-slide',
                  i === current && 'is-active',
                  i === current - 1 && 'is-exit-back',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-hidden={i !== current}
              >
                {i === current || i === current - 1 ? (
                  <>
                    {s.imageUrl ? (
                      <img className="firsts-photo" src={s.imageUrl} alt="" />
                    ) : (
                      <div className="firsts-photo is-empty">{t('albumNoPhoto')}</div>
                    )}
                    <p className="firsts-kicker">{formatDate(s.achieved_at, lang)}</p>
                    <h2 className="firsts-heading">{s.title}</h2>
                    <p className="firsts-body">
                      {t('firstsSlideMeta', { index: current + 1, total })}
                    </p>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </StoryReel>
      )}
    </div>
  )
}

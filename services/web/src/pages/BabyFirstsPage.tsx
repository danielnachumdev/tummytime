import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../api'
import { useRouteBaby } from '../babies'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { formatDate } from '../lib/format'
import { buildFirstsSlides } from '../lib/firstsReel'
import './BabyFirstsPage.css'

const SWIPE_MIN_PX = 48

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
  const touchStart = useRef<{ x: number; y: number } | null>(null)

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
  const slide = slides[current]

  const go = useCallback(
    (delta: number) => {
      if (!total) return
      setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)))
    },
    [total],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const rtl = i18n.dir(i18n.language) === 'rtl'
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        go(rtl ? -1 : 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        go(rtl ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, i18n])

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.changedTouches[0]
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY }
  }
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    const touch = e.changedTouches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return
    const rtl = i18n.dir(i18n.language) === 'rtl'
    if (dx < 0) go(rtl ? -1 : 1)
    else go(rtl ? 1 : -1)
  }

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
        subtitle={baby.name}
        actions={
          <ButtonLink to={`/babies/${id}`} variant="secondary" size="sm" icon="arrowLeft">
            {t('back')}
          </ButtonLink>
        }
      />

      {total === 0 ? (
        <EmptyState
          icon="star"
          title={t('firstsEmptyTitle')}
          body={t('firstsEmptyBody')}
          action={
            <ButtonLink to={`/babies/${id}#milestones`} variant="primary" icon="star">
              {t('milestones')}
            </ButtonLink>
          }
        />
      ) : (
        <div
          className="firsts-stage"
          role="region"
          aria-label={t('firstsStoryLabel')}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {slide && (
            <div className="firsts-slide">
              {slide.imageUrl ? (
                <img className="firsts-photo" src={slide.imageUrl} alt="" />
              ) : (
                <div className="firsts-photo is-empty">{t('albumNoPhoto')}</div>
              )}
              <p className="firsts-kicker">{formatDate(slide.achieved_at, lang)}</p>
              <h2 className="firsts-heading">{slide.title}</h2>
              <p className="firsts-body">
                {t('firstsSlideMeta', { index: current + 1, total })}
              </p>
            </div>
          )}
          <div className="firsts-controls">
            <Button
              variant="ghost"
              size="sm"
              icon="chevronLeft"
              iconOnly
              aria-label={t('firstsPrev')}
              disabled={current <= 0}
              onClick={() => go(-1)}
            />
            <div className="firsts-progress" aria-hidden>
              {slides.map((s, i) => (
                <span
                  key={s.id}
                  className={i < current ? 'is-done' : i === current ? 'is-current' : undefined}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              icon="chevronRight"
              iconOnly
              aria-label={t('firstsNext')}
              disabled={current >= total - 1}
              onClick={() => go(1)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

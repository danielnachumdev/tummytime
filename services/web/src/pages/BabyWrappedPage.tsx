import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type WrappedReport } from '../api'
import { useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { formatDate } from '../lib/format'
import {
  canvasToPngBlob,
  downloadBlob,
  drawWrappedShareCard,
} from '../lib/wrappedShareCard'
import {
  buildWrappedSlides,
  formatHourLabel,
  percentShare,
  type WrappedSlide,
} from '../lib/wrappedSlides'
import './BabyWrappedPage.css'

const SWIPE_MIN_PX = 48

function SlideBody({
  slide,
  report,
  lang,
}: {
  slide: WrappedSlide
  report: WrappedReport
  lang: string
}) {
  const { t } = useTranslation()
  const period =
    report.period_kind === 'year' && report.year != null
      ? t('wrappedYearLabel', { year: report.year })
      : t('wrappedAllTimeLabel')

  switch (slide.kind) {
    case 'intro':
      return (
        <>
          <div className="wrapped-avatar-row">
            <BabyAvatar
              name={report.baby_name}
              sex={null}
              avatarUrl={report.avatar_url}
              size="lg"
            />
          </div>
          <p className="wrapped-kicker">{period}</p>
          <h2 className="wrapped-title">{t('wrappedIntroTitle', { name: report.baby_name })}</h2>
          <p className="wrapped-body">
            {t('wrappedIntroBody', {
              from: formatDate(report.range_start, lang),
              to: formatDate(report.range_end, lang),
            })}
          </p>
          {!report.enough_data && (
            <p className="wrapped-hint">{t('wrappedNotEnoughHint')}</p>
          )}
        </>
      )
    case 'totals':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedTotalsKicker')}</p>
          <p className="wrapped-stat">{report.total_events}</p>
          <span className="wrapped-stat-unit">{t('wrappedTotalsUnit')}</span>
          <p className="wrapped-body">{t('wrappedTotalsBody')}</p>
        </>
      )
    case 'feedsDiapers':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedCareKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedCareTitle')}</h2>
          <div className="wrapped-split">
            <div className="wrapped-chip" data-tone="feed-left">
              <span className="wrapped-chip-value">{report.feeds_total}</span>
              <span className="wrapped-chip-label">{t('feeds')}</span>
            </div>
            <div className="wrapped-chip" data-tone="poop">
              <span className="wrapped-chip-value">{report.diapers_total}</span>
              <span className="wrapped-chip-label">{t('diapers')}</span>
            </div>
            {report.sleep_total > 0 && (
              <div className="wrapped-chip" data-tone="sleep">
                <span className="wrapped-chip-value">{report.sleep_total}</span>
                <span className="wrapped-chip-label">{t('sleep')}</span>
              </div>
            )}
          </div>
          {(report.feed_left > 0 || report.feed_right > 0 || report.feed_bottle > 0) && (
            <div className="wrapped-split">
              <div className="wrapped-chip" data-tone="feed-left">
                <span className="wrapped-chip-value">{report.feed_left}</span>
                <span className="wrapped-chip-label">{t('feedLeft')}</span>
              </div>
              <div className="wrapped-chip" data-tone="feed-right">
                <span className="wrapped-chip-value">{report.feed_right}</span>
                <span className="wrapped-chip-label">{t('feedRight')}</span>
              </div>
              <div className="wrapped-chip" data-tone="feed-bottle">
                <span className="wrapped-chip-value">{report.feed_bottle}</span>
                <span className="wrapped-chip-label">{t('feedBottle')}</span>
              </div>
            </div>
          )}
          {report.feed_streak_days > 1 && (
            <p className="wrapped-body">
              {t('wrappedFeedStreak', { days: report.feed_streak_days })}
            </p>
          )}
        </>
      )
    case 'busiestDay':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedBusiestKicker')}</p>
          <p className="wrapped-stat">{report.busiest_day_count}</p>
          <span className="wrapped-stat-unit">{t('wrappedBusiestUnit')}</span>
          <p className="wrapped-body">
            {t('wrappedBusiestBody', {
              date: report.busiest_day ? formatDate(report.busiest_day, lang) : '',
            })}
          </p>
          {report.busiest_hour != null && (
            <p className="wrapped-hint">
              {t('wrappedBusiestHour', { hour: formatHourLabel(report.busiest_hour) })}
            </p>
          )}
        </>
      )
    case 'nightShift':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedNightKicker')}</p>
          <p className="wrapped-stat">{report.night_events}</p>
          <span className="wrapped-stat-unit">{t('wrappedNightUnit')}</span>
          <p className="wrapped-body">
            {report.night_share != null
              ? t('wrappedNightBody', { percent: percentShare(report.night_share) })
              : t('wrappedNightBodyPlain')}
          </p>
        </>
      )
    case 'reporters':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedReportersKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedReportersTitle')}</h2>
          <p className="wrapped-body">{t('wrappedReportersBody')}</p>
          <div className="wrapped-reporters">
            {report.reporters.map((r) => (
              <div key={r.user_id} className="wrapped-reporter">
                <span className="wrapped-reporter-name">{r.display_name}</span>
                <span className="wrapped-reporter-count">{r.event_count}</span>
                <div className="wrapped-reporter-bar" aria-hidden>
                  <span style={{ width: `${percentShare(r.share)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )
    case 'milestones':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedMilestonesKicker')}</p>
          <h2 className="wrapped-title">
            {t('wrappedMilestonesTitle', { count: report.milestone_count })}
          </h2>
          {report.media_count > 0 && (
            <p className="wrapped-body">
              {t('wrappedMilestonesMedia', { count: report.media_count })}
            </p>
          )}
          {report.milestones.length > 0 && (
            <div className="wrapped-milestones">
              {report.milestones.map((m) => (
                <figure key={m.id} className="wrapped-milestone">
                  {m.image_url ? (
                    <img
                      className="wrapped-milestone-photo"
                      src={m.image_url}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <div className="wrapped-milestone-photo is-empty">{t('albumNoPhoto')}</div>
                  )}
                  <figcaption className="wrapped-milestone-title">{m.title}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </>
      )
    case 'growth': {
      const g = report.growth
      if (!g) return null
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedGrowthKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedGrowthTitle')}</h2>
          <div className="wrapped-split">
            {g.start_weight_kg != null && g.end_weight_kg != null && (
              <div className="wrapped-chip" data-tone="brand">
                <span className="wrapped-chip-value">
                  {g.start_weight_kg}→{g.end_weight_kg}
                </span>
                <span className="wrapped-chip-label">{t('wrappedGrowthWeight')}</span>
              </div>
            )}
            {g.start_height_cm != null && g.end_height_cm != null && (
              <div className="wrapped-chip" data-tone="brand">
                <span className="wrapped-chip-value">
                  {g.start_height_cm}→{g.end_height_cm}
                </span>
                <span className="wrapped-chip-label">{t('wrappedGrowthHeight')}</span>
              </div>
            )}
          </div>
          <p className="wrapped-body">{t('wrappedGrowthBody')}</p>
        </>
      )
    }
    case 'closing':
      return (
        <>
          <p className="wrapped-kicker">{t('brand')}</p>
          <h2 className="wrapped-title">{t('wrappedClosingTitle', { name: report.baby_name })}</h2>
          <p className="wrapped-body">{t('wrappedClosingBody')}</p>
        </>
      )
    default:
      return null
  }
}

export function BabyWrappedPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const lang = i18n.language
  const year = new Date().getFullYear()

  const [report, setReport] = useState<WrappedReport | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .wrapped(id, year)
      .then((data) => {
        if (cancelled) return
        setReport(data)
        setError('')
        setIndex(0)
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, year, t])

  const slides = useMemo(() => (report ? buildWrappedSlides(report) : []), [report])
  const total = slides.length
  const current = total ? Math.min(index, total - 1) : 0

  const go = useCallback(
    (delta: number) => {
      if (!total) return
      setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)))
    },
    [total],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        go(i18n.dir(i18n.language) === 'rtl' ? -1 : 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        go(i18n.dir(i18n.language) === 'rtl' ? 1 : -1)
      } else if (e.key === 'Home') {
        setIndex(0)
      } else if (e.key === 'End') {
        setIndex(Math.max(0, total - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, i18n, total])

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.changedTouches[0]
    if (!touch) return
    touchStart.current = { x: touch.clientX, y: touch.clientY }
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

  const exportShare = async () => {
    if (!report) return
    setShareBusy(true)
    setShareNote('')
    try {
      const canvas = drawWrappedShareCard(report, {
        brand: t('brand'),
        title: t('wrappedShareTitle', { name: report.baby_name, year: report.year ?? '' }),
        loggedLine: t('wrappedShareLogged', { count: report.total_events }),
        feedsLine: t('wrappedShareFeeds', { count: report.feeds_total }),
        diapersLine: t('wrappedShareDiapers', { count: report.diapers_total }),
        rangeLine: t('wrappedShareRange', {
          from: formatDate(report.range_start, lang),
          to: formatDate(report.range_end, lang),
        }),
      })
      const blob = await canvasToPngBlob(canvas)
      const filename = `tummytime-wrapped-${report.baby_id}-${report.year ?? 'all'}.png`
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t('wrappedShareTitle', { name: report.baby_name, year: report.year ?? '' }) })
        setShareNote(t('wrappedShareDone'))
      } else {
        downloadBlob(blob, filename)
        setShareNote(t('wrappedShareDownloaded'))
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setShareNote('')
      } else {
        setShareNote(errorMessage(err, t('wrappedShareFailed')))
      }
    } finally {
      setShareBusy(false)
    }
  }

  if (error) {
    return (
      <>
        <PageHeader
          eyebrow={t('wrappedEyebrow')}
          title={t('wrappedTitle')}
          actions={
            <ButtonLink to={`/babies/${id}`} variant="secondary" size="sm" icon="arrowLeft">
              {t('back')}
            </ButtonLink>
          }
        />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }

  if (!report) {
    return <LoadingState />
  }

  const slide = slides[current]
  const onClosing = slide?.kind === 'closing'

  return (
    <div className="wrapped">
      <PageHeader
        eyebrow={t('wrappedEyebrow')}
        title={t('wrappedTitle')}
        subtitle={
          report.period_kind === 'year' && report.year != null
            ? t('wrappedYearLabel', { year: report.year })
            : t('wrappedAllTimeLabel')
        }
        actions={
          <ButtonLink to={`/babies/${id}`} variant="secondary" size="sm" icon="arrowLeft">
            {t('back')}
          </ButtonLink>
        }
      />

      {!report.enough_data ? (
        <div className="wrapped-empty">
          <EmptyState icon="star" title={t('wrappedEmptyTitle')} body={t('wrappedEmptyBody')} />
          <div className="wrapped-actions">
            <ButtonLink to={`/babies/${id}/log`} variant="primary" icon="clock">
              {t('quickLog')}
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div
          className="wrapped-stage"
          role="region"
          aria-label={t('wrappedStoryLabel')}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {slides.map((s, i) => (
            <div
              key={s.kind}
              className={[
                'wrapped-slide',
                i === current && 'is-active',
                i === current - 1 && 'is-exit-back',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-hidden={i !== current}
            >
              {i === current || i === current - 1 ? (
                <SlideBody slide={s} report={report} lang={lang} />
              ) : null}
            </div>
          ))}

          <div className="wrapped-controls">
            <Button
              variant="ghost"
              size="sm"
              icon="chevronLeft"
              iconOnly
              aria-label={t('wrappedPrev')}
              disabled={current <= 0}
              onClick={() => go(-1)}
            />
            <div className="wrapped-progress" aria-hidden>
              {slides.map((s, i) => (
                <span
                  key={s.kind}
                  className={i < current ? 'is-done' : i === current ? 'is-current' : undefined}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              icon="chevronRight"
              iconOnly
              aria-label={t('wrappedNext')}
              disabled={current >= total - 1}
              onClick={() => go(1)}
            />
          </div>
        </div>
      )}

      {report.enough_data && onClosing && (
        <div className="wrapped-actions">
          <Button
            variant="primary"
            icon="download"
            busy={shareBusy}
            onClick={() => void exportShare()}
          >
            {t('wrappedShare')}
          </Button>
          <ButtonLink to={`/babies/${id}/album`} variant="secondary" icon="book">
            {t('openAlbum')}
          </ButtonLink>
        </div>
      )}
      {shareNote && <p className="wrapped-hint">{shareNote}</p>}
    </div>
  )
}

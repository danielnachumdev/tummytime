import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type WrappedReport } from '../../api'
import { useRouteBaby } from '../../babies'
import { Button, ButtonLink } from '../../components/Button'
import { CelebrationSharePanel } from '../../components/CelebrationSharePanel'
import { EmptyState, errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { PageHeader } from '../../components/PageHeader'
import { StoryReel } from '../../components/StoryReel'
import { celebrationPeriod } from '../../lib/celebrations'
import { formatDate } from '../../lib/format'
import {
  canvasToPngBlob,
  downloadBlob,
  drawWrappedShareCard,
} from '../../lib/wrappedShareCard'
import { buildWrappedSlides, wrappedSlideKey } from '../../lib/wrappedSlides'
import { WrappedSlideBody } from './WrappedSlideBody'
import './BabyWrappedPage.css'

export function BabyWrappedPage() {
  const { babyId = '', key: celebrationKey } = useParams()
  const id = Number(babyId)
  const celebrating = Boolean(celebrationKey)
  const { t, i18n } = useTranslation()
  useRouteBaby(id)
  const lang = i18n.language
  const year = new Date().getFullYear()

  const [report, setReport] = useState<WrappedReport | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = celebrating && celebrationKey
      ? api.celebrationWrapped(id, celebrationKey)
      : api.wrapped(id, year)
    load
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
  }, [id, year, t, celebrating, celebrationKey])

  const slides = useMemo(() => (report ? buildWrappedSlides(report) : []), [report])
  const total = slides.length
  const current = total ? Math.min(index, total - 1) : 0
  const slide = slides[current]
  const onClosing = slide?.kind === 'closing'
  const periodLabel = celebrating && celebrationKey
    ? celebrationPeriod(t, celebrationKey)
    : report?.period_kind === 'year' && report.year != null
      ? t('wrappedYearLabel', { year: report.year })
      : report?.period_kind === 'range'
        ? t('celebratePeriodLabel')
        : t('wrappedAllTimeLabel')
  const shareTitle = celebrating
    ? t('celebrateShareTitle', { name: report?.baby_name ?? '', period: periodLabel })
    : t('wrappedShareTitle', { name: report?.baby_name ?? '', year: report?.year ?? '' })

  const exportShare = async () => {
    if (!report) return
    setShareBusy(true)
    setShareNote('')
    try {
      const canvas = drawWrappedShareCard(report, {
        brand: t('brand'),
        title: shareTitle,
        loggedLine: t('wrappedShareLogged', { count: report.total_events }),
        feedsLine: t('wrappedShareFeeds', { count: report.feeds_total }),
        diapersLine: t('wrappedShareDiapers', { count: report.diapers_total }),
        rangeLine: t('wrappedShareRange', {
          from: formatDate(report.range_start, lang),
          to: formatDate(report.range_end, lang),
        }),
      })
      const blob = await canvasToPngBlob(canvas)
      const filename = celebrating
        ? `tummytime-celebrate-${report.baby_id}-${celebrationKey}.png`
        : `tummytime-wrapped-${report.baby_id}-${report.year ?? 'all'}.png`
      const file = new File([blob], filename, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: shareTitle,
        })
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

  const eyebrow = celebrating ? t('celebrateEyebrow') : t('wrappedEyebrow')
  const title = celebrating ? t('celebrateTitle') : t('wrappedTitle')

  if (error) {
    return (
      <>
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          backTo={`/babies/${id}/memories`}
        />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }

  if (!report) {
    return <LoadingState />
  }

  return (
    <div className="wrapped">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        subtitle={periodLabel}
        backTo={`/babies/${id}/memories`}
        actions={
          celebrating && celebrationKey ? (
            <Button variant="secondary" icon="link" onClick={() => setShareOpen(true)}>
              {t('celebrateShareLink')}
            </Button>
          ) : undefined
        }
      />

      {!report.enough_data ? (
        <EmptyState
          icon="star"
          title={celebrating ? t('celebrateEmptyTitle') : t('wrappedEmptyTitle')}
          body={celebrating ? t('celebrateEmptyBody') : t('wrappedEmptyBody')}
          action={
            <ButtonLink to={`/babies/${id}/log`} variant="primary" icon="clock">
              {t('quickLog')}
            </ButtonLink>
          }
        />
      ) : (
        <StoryReel
          className="wrapped-reel"
          count={total}
          index={current}
          onIndexChange={setIndex}
          label={celebrating ? t('celebrateStoryLabel') : t('wrappedStoryLabel')}
          paused={shareBusy}
          footer={
            onClosing ? (
              <>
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
              </>
            ) : undefined
          }
        >
          <div className="wrapped-slides">
            {slides.map((s, i) => (
              <div
                key={wrappedSlideKey(s, i)}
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
                  <WrappedSlideBody
                    slide={s}
                    report={report}
                    lang={lang}
                    periodLabel={periodLabel}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </StoryReel>
      )}

      {shareNote && <p className="wrapped-hint">{shareNote}</p>}
      {celebrating && celebrationKey && (
        <CelebrationSharePanel
          babyId={id}
          celebrationKey={celebrationKey}
          open={shareOpen}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  )
}

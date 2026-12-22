import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type PublicCelebrationShare } from '../api'
import { AlbumLanguageControl } from '../components/AlbumLanguageControl'
import { AlbumLocaleProvider } from '../components/AlbumLocaleContext'
import { EmptyState, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { StoryReel } from '../components/StoryReel'
import { albumDir, normalizeAlbumLang, type AlbumLang } from '../lib/albumLocale'
import { celebrationPeriod } from '../lib/celebrations'
import { buildWrappedSlides, wrappedSlideKey } from '../lib/wrappedSlides'
import { WrappedSlideBody } from './wrapped/WrappedSlideBody'
import './wrapped/BabyWrappedPage.css'
import './PublicCelebrationSharePage.css'

export function PublicCelebrationSharePage() {
  const { token = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { i18n } = useTranslation()
  const [share, setShare] = useState<PublicCelebrationShare | null>(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)

  const lang = normalizeAlbumLang(searchParams.get('lang') ?? i18n.language)
  const tShare = useMemo(() => i18n.getFixedT(lang), [i18n, lang])

  function setLang(nextLang: AlbumLang) {
    const next = new URLSearchParams(searchParams)
    next.set('lang', nextLang)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    if (!token) {
      setError(tShare('albumShareMissingToken'))
      return
    }
    let cancelled = false
    const tz = new Date().getTimezoneOffset()
    void api
      .getPublicCelebrationShare(token, lang, tz)
      .then((body) => {
        if (cancelled) return
        setShare(body)
        setError('')
        setIndex(0)
      })
      .catch(() => {
        if (cancelled) return
        setShare(null)
        setError(tShare('celebrateShareInvalid'))
      })
    return () => {
      cancelled = true
    }
  }, [token, lang, tShare])

  const report = share?.report
  const slides = useMemo(() => (report ? buildWrappedSlides(report) : []), [report])
  const total = slides.length
  const current = total ? Math.min(index, total - 1) : 0
  const periodLabel = share ? celebrationPeriod(tShare, share.celebration_key) : ''

  if (!share || !report) {
    return (
      <AlbumLocaleProvider lang={lang}>
        <div className="public-celebration-share" dir={albumDir(lang)} lang={lang}>
          <PageHeader
            title={tShare('celebrateSharePublicTitle')}
            actions={<AlbumLanguageControl value={lang} onChange={setLang} />}
          />
          {error ? <Notice tone="error">{error}</Notice> : <LoadingState />}
        </div>
      </AlbumLocaleProvider>
    )
  }

  return (
    <AlbumLocaleProvider lang={lang}>
      <div className="public-celebration-share wrapped" dir={albumDir(lang)} lang={lang}>
        <PageHeader
          eyebrow={tShare('celebrateSharePublicEyebrow')}
          title={tShare('celebrateSharePublicTitle')}
          subtitle={periodLabel}
          actions={<AlbumLanguageControl value={lang} onChange={setLang} />}
        />
        {!report.enough_data ? (
          <EmptyState
            icon="star"
            title={tShare('celebrateEmptyTitle')}
            body={tShare('celebrateEmptyBody')}
          />
        ) : (
          <StoryReel
            className="wrapped-reel"
            count={total}
            index={current}
            onIndexChange={setIndex}
            label={tShare('celebrateStoryLabel')}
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
      </div>
    </AlbumLocaleProvider>
  )
}

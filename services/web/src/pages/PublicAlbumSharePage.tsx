import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type PublicAlbumShare } from '../api'
import { AlbumBook } from '../components/album-book'
import { AlbumLanguageControl } from '../components/AlbumLanguageControl'
import { AlbumLocaleProvider } from '../components/AlbumLocaleContext'
import { AlbumMediaViewer } from '../components/AlbumMediaViewer'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { albumGallery, buildAlbumPages, type AlbumPage } from '../lib/albumLayout'
import { displayBabyName } from '../lib/babyName'
import {
  albumDir,
  catalogTitleMap,
  milestonesForAlbumLocale,
  normalizeAlbumLang,
  type AlbumLang,
  type CatalogTitleRow,
} from '../lib/albumLocale'
import './PublicAlbumSharePage.css'

export function PublicAlbumSharePage() {
  const { token = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, i18n } = useTranslation()
  const [share, setShare] = useState<PublicAlbumShare | null>(null)
  const [catalogByKey, setCatalogByKey] = useState<Map<string, CatalogTitleRow>>(() => new Map())
  const [error, setError] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  const [viewingIndex, setViewingIndex] = useState<number | null>(null)

  const albumLang = normalizeAlbumLang(searchParams.get('lang') ?? i18n.language)
  const tAlbum = useMemo(() => i18n.getFixedT(albumLang), [i18n, albumLang])

  function setAlbumLang(lang: AlbumLang) {
    const next = new URLSearchParams(searchParams)
    next.set('lang', lang)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    if (!token) {
      setError(t('albumShareMissingToken'))
      return
    }
    let cancelled = false
    void api
      .getPublicAlbumShare(token)
      .then((body) => {
        if (cancelled) return
        setShare(body)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setShare(null)
        setError(errorMessage(err, t('albumShareInvalid')))
      })
    return () => {
      cancelled = true
    }
  }, [token, t])

  useEffect(() => {
    let cancelled = false
    Promise.all([api.milestoneCatalog(), api.memoryCatalog()])
      .then(([milestonesCat, memoriesCat]) => {
        if (cancelled) return
        setCatalogByKey(catalogTitleMap([...milestonesCat, ...memoriesCat]))
      })
      .catch(() => {
        if (!cancelled) setCatalogByKey(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [])

  const baby = share?.baby
  const milestones = share?.milestones ?? []
  const localizedMilestones = useMemo(
    () => milestonesForAlbumLocale(milestones, albumLang, catalogByKey),
    [milestones, albumLang, catalogByKey],
  )
  const pages = useMemo<AlbumPage[]>(
    () =>
      baby
        ? buildAlbumPages({ ...baby, name: displayBabyName(baby, albumLang) }, localizedMilestones)
        : [],
    [baby, albumLang, localizedMilestones],
  )
  const gallery = useMemo(() => albumGallery(pages), [pages])
  const total = pages.length
  const rtl = albumDir(albumLang) === 'rtl'

  if (!share || !baby) {
    return (
      <AlbumLocaleProvider lang={albumLang}>
        <div className="public-album-share" dir={albumDir(albumLang)} lang={albumLang}>
          <PageHeader
            title={tAlbum('albumSharePublicTitle')}
            actions={<AlbumLanguageControl value={albumLang} onChange={setAlbumLang} />}
          />
          {error ? <Notice tone="error">{error}</Notice> : <LoadingState />}
        </div>
      </AlbumLocaleProvider>
    )
  }

  return (
    <AlbumLocaleProvider lang={albumLang}>
      <div className="public-album-share" dir={albumDir(albumLang)} lang={albumLang}>
        <PageHeader
          eyebrow={tAlbum('albumSharePublicEyebrow')}
          title={tAlbum('albumTitle', { name: displayBabyName(baby, albumLang) })}
          actions={<AlbumLanguageControl value={albumLang} onChange={setAlbumLang} />}
        />

        <AlbumBook
          pages={pages}
          babyId={baby.id}
          pageIndex={pageIndex}
          onPageIndexChange={setPageIndex}
          readOnly
          navigationPaused={viewingIndex != null}
          onOpenMedia={(slot) => {
            const index = gallery.findIndex((item) => item.slot.mediaId === slot.mediaId)
            if (index >= 0) setViewingIndex(index)
          }}
        />

        {total <= 1 && (
          <EmptyState
            icon="star"
            title={tAlbum('albumShareEmptyTitle')}
            body={tAlbum('albumShareEmptyBody')}
          />
        )}

        {viewingIndex != null && gallery[viewingIndex] && (
          <AlbumMediaViewer
            items={gallery}
            index={viewingIndex}
            rtl={rtl}
            onIndexChange={(next) => {
              setViewingIndex(next)
              setPageIndex(gallery[next].pageIndex)
            }}
            onClose={() => setViewingIndex(null)}
          />
        )}
      </div>
    </AlbumLocaleProvider>
  )
}

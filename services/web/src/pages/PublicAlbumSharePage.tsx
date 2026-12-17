import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type PublicAlbumShare } from '../api'
import { AlbumBook } from '../components/AlbumBook'
import { AlbumMediaViewer } from '../components/AlbumMediaViewer'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { buildAlbumPages, type AlbumMediaSlot, type AlbumPage } from '../lib/albumLayout'
import './PublicAlbumSharePage.css'

export function PublicAlbumSharePage() {
  const { token = '' } = useParams()
  const { t } = useTranslation()
  const [share, setShare] = useState<PublicAlbumShare | null>(null)
  const [error, setError] = useState('')
  const [pageIndex, setPageIndex] = useState(0)
  const [viewing, setViewing] = useState<{ slot: AlbumMediaSlot; title: string } | null>(null)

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

  const baby = share?.baby
  const milestones = share?.milestones ?? []
  const pages = useMemo<AlbumPage[]>(
    () => (baby ? buildAlbumPages(baby, milestones) : []),
    [baby, milestones],
  )
  const total = pages.length

  if (!share || !baby) {
    return (
      <div className="public-album-share">
        <PageHeader title={t('albumSharePublicTitle')} />
        {error ? <Notice tone="error">{error}</Notice> : <LoadingState />}
      </div>
    )
  }

  return (
    <div className="public-album-share">
      <PageHeader
        eyebrow={t('albumSharePublicEyebrow')}
        title={t('albumTitle', { name: baby.name })}
      />

      <AlbumBook
        pages={pages}
        babyId={baby.id}
        pageIndex={pageIndex}
        onPageIndexChange={setPageIndex}
        readOnly
        navigationPaused={viewing != null}
        onOpenMedia={(slot, p) => setViewing({ slot, title: p.title })}
      />

      {total <= 1 && (
        <EmptyState icon="star" title={t('albumShareEmptyTitle')} body={t('albumShareEmptyBody')} />
      )}

      {viewing && (
        <AlbumMediaViewer slot={viewing.slot} title={viewing.title} onClose={() => setViewing(null)} />
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../../api'
import { useRouteBaby } from '../../babies'
import { AlbumBook } from '../../components/album-book'
import { AlbumLanguageControl } from '../../components/AlbumLanguageControl'
import { AlbumLocaleProvider } from '../../components/AlbumLocaleContext'
import { AlbumMediaViewer } from '../../components/AlbumMediaViewer'
import { AlbumSharePanel } from '../../components/AlbumSharePanel'
import { ButtonLink } from '../../components/Button'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState, errorMessage, LoadingState, Notice } from '../../components/Feedback'
import { PageHeader } from '../../components/PageHeader'
import { useToast } from '../../components/Toast'
import {
  albumGallery,
  buildAlbumPages,
  pickAlbumLayout,
  templatesForSlotCount,
  type AlbumLayoutId,
  type AlbumMediaSlot,
  type AlbumMilestonePage,
  type AlbumPage,
} from '../../lib/albumLayout'
import {
  albumDir,
  catalogTitleMap,
  milestonesForAlbumLocale,
  normalizeAlbumLang,
  type AlbumLang,
  type CatalogTitleRow,
} from '../../lib/albumLocale'
import { displayBabyName } from '../../lib/babyName'
import { AlbumExportMenu } from './AlbumExportMenu'
import { AlbumExportNotices } from './AlbumExportNotices'
import { AlbumLayoutBar } from './AlbumLayoutBar'
import { useAlbumExport } from '../../hooks/useAlbumExport'
import './BabyAlbumPage.css'

export function BabyAlbumPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  const toast = useToast()
  useRouteBaby(id)
  const [searchParams, setSearchParams] = useSearchParams()
  const [baby, setBaby] = useState<Baby | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [catalogByKey, setCatalogByKey] = useState<Map<string, CatalogTitleRow>>(() => new Map())
  const [error, setError] = useState('')
  const [pageIndex, setPageIndex] = useState(() => Math.max(0, Number(searchParams.get('page') || 1) - 1))
  const [viewingIndex, setViewingIndex] = useState<number | null>(null)
  const [layoutBusy, setLayoutBusy] = useState(false)
  const albumLang = normalizeAlbumLang(searchParams.get('lang') ?? i18n.language)
  const rtl = albumDir(albumLang) === 'rtl'
  const tAlbum = useMemo(() => i18n.getFixedT(albumLang), [i18n, albumLang])

  function setAlbumLang(lang: AlbumLang) {
    const next = new URLSearchParams(searchParams)
    next.set('lang', lang)
    setSearchParams(next, { replace: true })
  }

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
  const current = total ? Math.min(pageIndex, total - 1) : 0
  const currentPage = total ? pages[current] : null
  const layoutPage =
    currentPage?.type === 'milestone' && currentPage.slots.some((s) => s.kind !== 'empty')
      ? currentPage
      : null
  const exportState = useAlbumExport(id, rtl, total)
  const applyExportCatalog = exportState.applyExportCatalog

  useEffect(() => {
    let cancelled = false
    Promise.all([
      api.getBaby(id),
      api.listMilestones(id),
      api.listAlbumExportOptions(id),
      api.lupaStatus().catch(() => null),
    ])
      .then(([b, ms, catalog, lupa]) => {
        if (cancelled) return
        setBaby(b)
        setMilestones(ms)
        applyExportCatalog(catalog, lupa)
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t, applyExportCatalog])

  async function setPageLayout(page: AlbumMilestonePage, next: AlbumLayoutId | null) {
    setLayoutBusy(true)
    try {
      const updated = await api.updateMilestone(id, page.milestoneId, { album_layout: next })
      setMilestones((rows) => rows.map((m) => (m.id === updated.id ? updated : m)))
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setLayoutBusy(false)
    }
  }

  function cycleLayout(page: AlbumMilestonePage, direction: -1 | 1) {
    const mediaSlots = page.slots.filter((s): s is AlbumMediaSlot => s.kind !== 'empty')
    const options = templatesForSlotCount(mediaSlots.length)
    if (!options.length) return
    const autoId = pickAlbumLayout({ slots: mediaSlots, overrideId: null })
    const ids = options.map((o) => o.id)
    const currentId = page.layoutOverridden ? page.layout : autoId
    const idx = Math.max(0, ids.indexOf(currentId))
    const next = ids[(idx + direction + ids.length) % ids.length]
    void setPageLayout(page, next)
  }

  useEffect(() => {
    if (!total) return
    const wanted = current > 0 ? String(current + 1) : null
    if (searchParams.get('page') === wanted) return
    const next = new URLSearchParams(searchParams)
    if (wanted) next.set('page', wanted)
    else next.delete('page')
    setSearchParams(next, { replace: true })
  }, [current, total, searchParams, setSearchParams])

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  return (
    <AlbumLocaleProvider lang={albumLang}>
      <div className="album-page" dir={albumDir(albumLang)} lang={albumLang}>
      <PageHeader
        eyebrow={tAlbum('albumEyebrow')}
        title={tAlbum('albumTitle', { name: displayBabyName(baby, albumLang) })}
        backTo={`/babies/${id}/memories`}
        actions={
          <>
            <AlbumLanguageControl value={albumLang} onChange={setAlbumLang} />
            <AlbumExportMenu
              tAlbum={tAlbum}
              exportMenuId={exportState.exportMenuId}
              exportMenuRef={exportState.exportMenuRef}
              exportMenuPanelRef={exportState.exportMenuPanelRef}
              exportMenuOpen={exportState.exportMenuOpen}
              exportMenuPlacement={exportState.exportMenuPlacement}
              anyExportBusy={exportState.anyExportBusy}
              exportOptions={exportState.exportOptions}
              total={total}
              lupaOauthAvailable={exportState.lupaOauthAvailable}
              lupaLocalhostOnly={exportState.lupaLocalhostOnly}
              lupaConnected={exportState.lupaConnected}
              onToggle={() => exportState.setExportMenuOpen((open) => !open)}
              onChoose={exportState.chooseExportOption}
            />
          </>
        }
      />
      <AlbumExportNotices
        tAlbum={tAlbum}
        error={error}
        exportError={exportState.exportError}
        exportProgress={exportState.exportProgress}
        mcpBusy={exportState.mcpBusy}
        mcpPhase={exportState.mcpPhase}
        mcpDone={exportState.mcpDone}
      />

      {layoutPage && (
        <AlbumLayoutBar
          tAlbum={tAlbum}
          layoutPage={layoutPage}
          layoutBusy={layoutBusy}
          onSetLayout={(page, next) => void setPageLayout(page, next)}
          onCycle={cycleLayout}
        />
      )}

      <AlbumBook
        pages={pages}
        babyId={id}
        pageIndex={pageIndex}
        onPageIndexChange={setPageIndex}
        navigationPaused={viewingIndex != null}
        onOpenMedia={(slot) => {
          const index = gallery.findIndex((item) => item.slot.mediaId === slot.mediaId)
          if (index >= 0) setViewingIndex(index)
        }}
      />

      {total <= 1 && (
        <EmptyState
          icon="star"
          title={tAlbum('albumEmptyTitle')}
          body={tAlbum('albumEmptyHint')}
          action={
            <ButtonLink to={`/babies/${id}/memories#milestones`} variant="primary" icon="star">
              {tAlbum('milestones')}
            </ButtonLink>
          }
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

      <AlbumSharePanel
        babyId={id}
        open={exportState.sharePanelOpen}
        onClose={() => exportState.setSharePanelOpen(false)}
      />

      <ConfirmDialog
        open={exportState.mcpConfirmOpen}
        title={tAlbum('albumLupaOnlineConfirmTitle')}
        message={tAlbum('albumLupaOnlineConfirm')}
        confirmLabel={tAlbum('albumLupaOnlineConfirmAction')}
        onCancel={() => exportState.setMcpConfirmOpen(false)}
        onConfirm={() => {
          exportState.setMcpConfirmOpen(false)
          void exportState.exportLupaOnline()
        }}
      />
      </div>
    </AlbumLocaleProvider>
  )
}

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../api'
import { useRouteBaby } from '../babies'
import { AlbumBook } from '../components/AlbumBook'
import { AlbumLanguageControl } from '../components/AlbumLanguageControl'
import { AlbumLocaleProvider } from '../components/AlbumLocaleContext'
import { AlbumMediaViewer } from '../components/AlbumMediaViewer'
import { AlbumSharePanel } from '../components/AlbumSharePanel'
import { Button, ButtonLink } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import {
  albumExportOptionsFromCatalog,
  type AlbumExportOption,
  type AlbumExportOptionId,
} from '../lib/albumExportOptions'
import {
  buildAlbumPages,
  pickAlbumLayout,
  templatesForSlotCount,
  type AlbumLayoutId,
  type AlbumMediaSlot,
  type AlbumMilestonePage,
  type AlbumPage,
} from '../lib/albumLayout'
import {
  albumDir,
  catalogTitleMap,
  milestonesForAlbumLocale,
  normalizeAlbumLang,
  type AlbumLang,
  type CatalogTitleRow,
} from '../lib/albumLocale'
import './BabyAlbumPage.css'

/** Keep the Share & export menu inside the visual viewport on narrow screens. */
const MENU_PAD_PX = 8
const MENU_GAP_PX = 6
const MENU_MAX_WIDTH_PX = 22 * 16

type MenuPlacement = {
  top: number
  left: number
  width: number
  maxHeight: number
}

function placeAnchoredMenu(
  anchor: HTMLElement,
  menu: HTMLElement,
  rtl: boolean,
): MenuPlacement {
  const trigger = anchor.querySelector('button') ?? anchor
  const rect = trigger.getBoundingClientRect()
  const vw = window.visualViewport?.width ?? window.innerWidth
  const vh = window.visualViewport?.height ?? window.innerHeight
  const offsetTop = window.visualViewport?.offsetTop ?? 0
  const offsetLeft = window.visualViewport?.offsetLeft ?? 0
  const width = Math.min(MENU_MAX_WIDTH_PX, vw - MENU_PAD_PX * 2)

  menu.style.width = `${width}px`
  menu.style.maxHeight = 'none'
  const naturalHeight = menu.scrollHeight
  const maxAllowed = Math.min(vh * 0.7, vh - MENU_PAD_PX * 2)
  const spaceBelow = vh - (rect.bottom - offsetTop) - MENU_GAP_PX - MENU_PAD_PX
  const spaceAbove = rect.top - offsetTop - MENU_GAP_PX - MENU_PAD_PX
  const openBelow = spaceBelow >= Math.min(naturalHeight, 12 * 16) || spaceBelow >= spaceAbove
  const maxHeight = Math.max(8 * 16, Math.min(maxAllowed, openBelow ? spaceBelow : spaceAbove))
  const height = Math.min(naturalHeight, maxHeight)
  let left = rtl ? rect.left - offsetLeft : rect.right - offsetLeft - width
  left = Math.min(Math.max(MENU_PAD_PX + offsetLeft, left), offsetLeft + vw - MENU_PAD_PX - width)
  const top = openBelow
    ? rect.bottom + MENU_GAP_PX
    : Math.max(MENU_PAD_PX + offsetTop, rect.top - MENU_GAP_PX - height)
  return { top, left, width, maxHeight }
}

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
  const [viewing, setViewing] = useState<{ slot: AlbumMediaSlot; title: string } | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [sharePanelOpen, setSharePanelOpen] = useState(false)
  const [exportOptions, setExportOptions] = useState<AlbumExportOption[]>([])
  const [lupaConnected, setLupaConnected] = useState(false)
  const [lupaOauthAvailable, setLupaOauthAvailable] = useState(true)
  const [mcpBusy, setMcpBusy] = useState(false)
  const [mcpConfirmOpen, setMcpConfirmOpen] = useState(false)
  const [mcpPhase, setMcpPhase] = useState<'' | 'starting' | 'uploading' | 'finishing'>('')
  const [mcpDone, setMcpDone] = useState<{
    uploaded: number
    openUrl: string | null
    closed: boolean
    hint: string
  } | null>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const exportMenuPanelRef = useRef<HTMLDivElement>(null)
  const exportMenuId = useId()
  const albumLang = normalizeAlbumLang(searchParams.get('lang') ?? i18n.language)
  const rtl = albumDir(albumLang) === 'rtl'
  const tAlbum = useMemo(() => i18n.getFixedT(albumLang), [i18n, albumLang])
  const [exportMenuPlacement, setExportMenuPlacement] = useState<MenuPlacement | null>(null)
  const [layoutBusy, setLayoutBusy] = useState(false)
  const anyExportBusy = exportBusy || mcpBusy

  function setAlbumLang(lang: AlbumLang) {
    const next = new URLSearchParams(searchParams)
    next.set('lang', lang)
    setSearchParams(next, { replace: true })
  }

  async function exportLupa() {
    setExportBusy(true)
    setExportError('')
    setExportMenuOpen(false)
    try {
      const { blob, filename } = await api.exportAlbumEpb(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(errorMessage(err, t('albumExportError')))
    } finally {
      setExportBusy(false)
    }
  }

  async function exportLupaOnline() {
    setMcpBusy(true)
    setMcpDone(null)
    setMcpPhase('starting')
    const phaseTimer = window.setTimeout(() => setMcpPhase('uploading'), 1200)
    const finishTimer = window.setTimeout(() => setMcpPhase('finishing'), 8000)
    try {
      const result = await api.lupaAlbumExport(id)
      setMcpDone({
        uploaded: result.uploaded,
        openUrl: result.open_url?.trim() || null,
        closed: Boolean(result.closed),
        hint: result.hint,
      })
      setMcpPhase('')
      toast({ message: t('albumLupaOnlineSuccess'), tone: 'success' })
    } catch (err) {
      toast({
        message: errorMessage(err, t('albumLupaOnlineError')),
        tone: 'error',
      })
      setMcpPhase('')
    } finally {
      window.clearTimeout(phaseTimer)
      window.clearTimeout(finishTimer)
      setMcpBusy(false)
    }
  }

  function chooseExportOption(optionId: AlbumExportOptionId) {
    setExportMenuOpen(false)
    if (optionId === 'share') {
      setSharePanelOpen(true)
      return
    }
    if (optionId === 'epb') {
      void exportLupa()
      return
    }
    if (optionId === 'lupa_mcp') {
      if (!lupaOauthAvailable || !lupaConnected) return
      setMcpConfirmOpen(true)
    }
  }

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
        setExportOptions(albumExportOptionsFromCatalog(catalog))
        setLupaConnected(Boolean(lupa?.connected))
        setLupaOauthAvailable(
          lupa == null || (lupa.oauth_available !== false && lupa.availability !== 'tbd'),
        )
        setError('')
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, t('genericError')))
      })
    return () => {
      cancelled = true
    }
  }, [id, t])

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

  useEffect(() => {
    if (!exportMenuOpen) return
    function onPointer(e: MouseEvent) {
      if (exportMenuRef.current?.contains(e.target as Node)) return
      setExportMenuOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setExportMenuOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [exportMenuOpen])

  const localizedMilestones = useMemo(
    () => milestonesForAlbumLocale(milestones, albumLang, catalogByKey),
    [milestones, albumLang, catalogByKey],
  )
  const pages = useMemo<AlbumPage[]>(
    () => (baby ? buildAlbumPages(baby, localizedMilestones) : []),
    [baby, localizedMilestones],
  )
  const total = pages.length
  const current = total ? Math.min(pageIndex, total - 1) : 0
  const currentPage = total ? pages[current] : null
  const layoutPage =
    currentPage?.type === 'milestone' && currentPage.slots.some((s) => s.kind !== 'empty')
      ? currentPage
      : null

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

  useLayoutEffect(() => {
    if (!exportMenuOpen) {
      setExportMenuPlacement(null)
      return
    }
    const anchor = exportMenuRef.current
    const menu = exportMenuPanelRef.current
    if (!anchor || !menu) return

    function update() {
      if (!anchor || !menu) return
      const next = placeAnchoredMenu(anchor, menu, rtl)
      setExportMenuPlacement((prev) =>
        prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight
          ? prev
          : next,
      )
    }

    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
    }
  }, [exportMenuOpen, rtl, lupaConnected, lupaOauthAvailable, total])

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
        title={tAlbum('albumTitle', { name: baby.name })}
        backTo={`/babies/${id}`}
        actions={
          <>
            <AlbumLanguageControl value={albumLang} onChange={setAlbumLang} />
          <div className="album-export" ref={exportMenuRef}>
            <Button
              variant="secondary"
              icon="link"
              iconEnd="chevronDown"
              busy={anyExportBusy}
              disabled={anyExportBusy}
              aria-expanded={exportMenuOpen}
              aria-controls={exportMenuId}
              aria-haspopup="menu"
              onClick={() => setExportMenuOpen((open) => !open)}
            >
              {tAlbum('albumExport')}
            </Button>
            {exportMenuOpen && (
              <div
                id={exportMenuId}
                ref={exportMenuPanelRef}
                className="album-export-menu"
                role="menu"
                aria-label={tAlbum('albumExportMenuLabel')}
                style={
                  exportMenuPlacement
                    ? ({
                        top: exportMenuPlacement.top,
                        left: exportMenuPlacement.left,
                        width: exportMenuPlacement.width,
                        maxHeight: exportMenuPlacement.maxHeight,
                      } satisfies CSSProperties)
                    : ({ visibility: 'hidden' } satisfies CSSProperties)
                }
              >
                {exportOptions.map((option) => {
                  const needsPages = option.requiresPages && total <= 0
                  const lupaTbd = option.requiresLupaOauth && !lupaOauthAvailable
                  const needsConnect =
                    option.requiresLupaOauth && lupaOauthAvailable && !lupaConnected
                  if (needsPages) {
                    return (
                      <div
                        key={option.id}
                        className="album-export-option album-export-option-blocked"
                        role="none"
                      >
                        <p className="album-export-option-label">{tAlbum(option.labelKey)}</p>
                        <p className="album-export-option-hint">{tAlbum('albumExportNeedsPages')}</p>
                      </div>
                    )
                  }
                  if (lupaTbd) {
                    return (
                      <div
                        key={option.id}
                        className="album-export-option album-export-option-blocked"
                        role="none"
                      >
                        <p className="album-export-option-label">
                          {tAlbum(option.labelKey)} · {tAlbum('lupaTbd')}
                        </p>
                        <p className="album-export-option-hint">{tAlbum('albumLupaTbdHint')}</p>
                      </div>
                    )
                  }
                  if (needsConnect) {
                    return (
                      <div key={option.id} className="album-export-option album-export-option-blocked" role="none">
                        <p className="album-export-option-label">{tAlbum(option.labelKey)}</p>
                        <p className="album-export-option-hint">{tAlbum('albumLupaConnectHint')}</p>
                        <ButtonLink variant="ghost" size="sm" icon="link" to="/settings#lupa">
                          {tAlbum('albumLupaConnect')}
                        </ButtonLink>
                      </div>
                    )
                  }
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitem"
                      className="album-export-option"
                      disabled={anyExportBusy}
                      onClick={() => chooseExportOption(option.id)}
                    >
                      <span className="album-export-option-label">{tAlbum(option.labelKey)}</span>
                      <span className="album-export-option-hint">{tAlbum(option.hintKey)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          </>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {exportError && <Notice tone="error">{exportError}</Notice>}
      {mcpBusy && (
        <Notice tone="info" title={tAlbum('albumLupaOnlineWorking')}>
          {mcpPhase === 'finishing'
            ? tAlbum('albumLupaOnlinePhaseFinish')
            : mcpPhase === 'uploading'
              ? tAlbum('albumLupaOnlinePhaseUpload')
              : tAlbum('albumLupaOnlinePhaseStart')}
        </Notice>
      )}
      {mcpDone && !mcpBusy && (
        <div className="album-lupa-online">
          <Notice tone="success" title={tAlbum('albumLupaOnlineDoneTitle')}>
            {mcpDone.hint} {tAlbum('albumLupaOnlineUploaded', { count: mcpDone.uploaded })}
          </Notice>
          {mcpDone.openUrl ? (
            <p>
              <a href={mcpDone.openUrl} target="_blank" rel="noreferrer">
                {tAlbum('albumLupaOnlineOpen')}
              </a>
            </p>
          ) : (
            <p className="album-export-hint">{tAlbum('albumLupaOnlineOpenFallback')}</p>
          )}
        </div>
      )}

      {layoutPage && (
        <div className="album-layout-bar" role="group" aria-label={tAlbum('albumLayoutLabel')}>
          <span className="album-layout-bar-label">{tAlbum('albumLayoutLabel')}</span>
          <div className="album-layout-bar-controls">
            <Button
              variant={layoutPage.layoutOverridden ? 'secondary' : 'primary'}
              size="sm"
              disabled={layoutBusy}
              onClick={() => void setPageLayout(layoutPage, null)}
            >
              {tAlbum('albumLayoutAuto')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon="chevronLeft"
              iconOnly
              disabled={layoutBusy || templatesForSlotCount(
                layoutPage.slots.filter((s) => s.kind !== 'empty').length,
              ).length < 2}
              aria-label={tAlbum('albumLayoutPrev')}
              onClick={() => cycleLayout(layoutPage, -1)}
            />
            <span className="album-layout-bar-name" aria-live="polite">
              {tAlbum(`albumLayout_${layoutPage.layout}`)}
              {!layoutPage.layoutOverridden ? ` · ${tAlbum('albumLayoutAuto')}` : ''}
            </span>
            <Button
              variant="secondary"
              size="sm"
              icon="chevronRight"
              iconOnly
              disabled={layoutBusy || templatesForSlotCount(
                layoutPage.slots.filter((s) => s.kind !== 'empty').length,
              ).length < 2}
              aria-label={tAlbum('albumLayoutNext')}
              onClick={() => cycleLayout(layoutPage, 1)}
            />
          </div>
        </div>
      )}

      <AlbumBook
        pages={pages}
        babyId={id}
        pageIndex={pageIndex}
        onPageIndexChange={setPageIndex}
        navigationPaused={viewing != null}
        onOpenMedia={(slot, p) => setViewing({ slot, title: p.title })}
      />

      {total <= 1 && (
        <EmptyState
          icon="star"
          title={tAlbum('milestonesTimelineEmpty')}
          body={tAlbum('albumEmptyHint')}
          action={
            <ButtonLink to={`/babies/${id}#milestones`} variant="primary" icon="star">
              {tAlbum('milestones')}
            </ButtonLink>
          }
        />
      )}

      {viewing && (
        <AlbumMediaViewer slot={viewing.slot} title={viewing.title} onClose={() => setViewing(null)} />
      )}

      <AlbumSharePanel
        babyId={id}
        open={sharePanelOpen}
        onClose={() => setSharePanelOpen(false)}
      />

      <ConfirmDialog
        open={mcpConfirmOpen}
        title={tAlbum('albumLupaOnlineConfirmTitle')}
        message={tAlbum('albumLupaOnlineConfirm')}
        confirmLabel={tAlbum('albumLupaOnlineConfirmAction')}
        onCancel={() => setMcpConfirmOpen(false)}
        onConfirm={() => {
          setMcpConfirmOpen(false)
          void exportLupaOnline()
        }}
      />
      </div>
    </AlbumLocaleProvider>
  )
}

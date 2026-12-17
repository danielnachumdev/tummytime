import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type TouchEvent,
} from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../api'
import { useRouteBaby } from '../babies'
import { AlbumMediaViewer } from '../components/AlbumMediaViewer'
import { AlbumSharePanel } from '../components/AlbumSharePanel'
import { AlbumSheet } from '../components/AlbumSheet'
import { Button, ButtonLink } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import {
  ALBUM_EXPORT_OPTIONS,
  type AlbumExportOptionId,
} from '../lib/albumExportOptions'
import {
  buildAlbumPages,
  buildAlbumSpreads,
  firstPageOfSpread,
  spreadIndexForPage,
  type AlbumMediaSlot,
  type AlbumPage,
} from '../lib/albumLayout'
import './BabyAlbumPage.css'

/** Below this book width, show one page at a time instead of a two-page spread. */
const SPREAD_MIN_WIDTH = 560
const SWIPE_MIN_PX = 48
/** Keep the Share & export menu inside the visual viewport on narrow screens. */
const MENU_PAD_PX = 8
const MENU_GAP_PX = 6
const MENU_MAX_WIDTH_PX = 22 * 16

type Turn = 'forward' | 'back'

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

function useSinglePage(ref: RefObject<HTMLElement | null>, ready: boolean): boolean {
  const [single, setSingle] = useState(() => window.innerWidth < SPREAD_MIN_WIDTH)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSingle(el.clientWidth < SPREAD_MIN_WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, ready])
  return single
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
  const [error, setError] = useState('')
  const [pageIndex, setPageIndex] = useState(() => Math.max(0, Number(searchParams.get('page') || 1) - 1))
  const [turn, setTurn] = useState<Turn | null>(null)
  const [viewing, setViewing] = useState<{ slot: AlbumMediaSlot; title: string } | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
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
  const bookRef = useRef<HTMLDivElement>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const exportMenuPanelRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const exportMenuId = useId()
  const rtl = i18n.dir(i18n.language) === 'rtl'
  const [exportMenuPlacement, setExportMenuPlacement] = useState<MenuPlacement | null>(null)
  const closeViewer = useCallback(() => setViewing(null), [])
  const anyExportBusy = exportBusy || mcpBusy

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
      document.getElementById('album-share')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
    Promise.all([api.getBaby(id), api.listMilestones(id), api.lupaStatus().catch(() => null)])
      .then(([b, ms, lupa]) => {
        if (cancelled) return
        setBaby(b)
        setMilestones(ms)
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

  const pages = useMemo<AlbumPage[]>(() => (baby ? buildAlbumPages(baby, milestones) : []), [baby, milestones])
  const spreads = useMemo(() => buildAlbumSpreads(pages), [pages])
  const single = useSinglePage(bookRef, baby != null)
  const total = pages.length
  const current = total ? Math.min(pageIndex, total - 1) : 0
  const viewCount = single ? total : spreads.length
  const viewIndex = single ? current : spreadIndexForPage(current)
  const viewPages: (AlbumPage | null)[] = single
    ? pages.slice(current, current + 1)
    : (spreads[viewIndex] ?? [])
  const isCoverView = !single && viewIndex === 0
  const shown = !single && !isCoverView && viewPages.length === 1 ? [...viewPages, null] : viewPages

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

  const go = useCallback(
    (delta: number) => {
      const target = Math.min(Math.max(viewIndex + delta, 0), viewCount - 1)
      if (target === viewIndex) return
      setTurn(delta > 0 ? 'forward' : 'back')
      setPageIndex(single ? target : firstPageOfSpread(target))
    },
    [single, viewCount, viewIndex],
  )

  const goTo = useCallback(
    (index: number) => {
      if (!total) return
      const target = Math.min(Math.max(index, 0), total - 1)
      setTurn(target >= current ? 'forward' : 'back')
      setPageIndex(target)
    },
    [current, total],
  )

  useEffect(() => {
    if (viewing) return
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], video, audio')) return
      const forwardKey = rtl ? 'ArrowLeft' : 'ArrowRight'
      const backKey = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forwardKey || e.key === 'PageDown') go(1)
      else if (e.key === backKey || e.key === 'PageUp') go(-1)
      else if (e.key === 'Home') goTo(0)
      else if (e.key === 'End') goTo(total - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, goTo, rtl, total, viewing])

  function onTouchStart(e: TouchEvent) {
    const touch = e.touches[0]
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  function onTouchEnd(e: TouchEvent) {
    const start = touchStart.current
    touchStart.current = null
    const touch = e.changedTouches[0]
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return
    const forward = rtl ? dx > 0 : dx < 0
    go(forward ? 1 : -1)
  }

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const numbers = shown.filter((p): p is AlbumPage => p != null).map((p) => p.number)
  const indicator =
    numbers.length > 1
      ? t('albumPagesOf', { from: numbers[0], to: numbers[numbers.length - 1], total })
      : t('albumPageOf', { page: numbers[0] ?? 1, total })
  const viewKey = shown.map((p) => p?.key ?? 'blank').join('|')

  return (
    <>
      <PageHeader
        eyebrow={t('albumEyebrow')}
        title={t('albumTitle', { name: baby.name })}
        backTo={`/babies/${id}`}
        actions={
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
              {t('albumExport')}
            </Button>
            {exportMenuOpen && (
              <div
                id={exportMenuId}
                ref={exportMenuPanelRef}
                className="album-export-menu"
                role="menu"
                aria-label={t('albumExportMenuLabel')}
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
                {ALBUM_EXPORT_OPTIONS.map((option) => {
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
                        <p className="album-export-option-label">{t(option.labelKey)}</p>
                        <p className="album-export-option-hint">{t('albumExportNeedsPages')}</p>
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
                          {t(option.labelKey)} · {t('lupaTbd')}
                        </p>
                        <p className="album-export-option-hint">{t('albumLupaTbdHint')}</p>
                      </div>
                    )
                  }
                  if (needsConnect) {
                    return (
                      <div key={option.id} className="album-export-option album-export-option-blocked" role="none">
                        <p className="album-export-option-label">{t(option.labelKey)}</p>
                        <p className="album-export-option-hint">{t('albumLupaConnectHint')}</p>
                        <ButtonLink variant="ghost" size="sm" icon="link" to="/settings#lupa">
                          {t('albumLupaConnect')}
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
                      <span className="album-export-option-label">{t(option.labelKey)}</span>
                      <span className="album-export-option-hint">{t(option.hintKey)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {exportError && <Notice tone="error">{exportError}</Notice>}
      {mcpBusy && (
        <Notice tone="info" title={t('albumLupaOnlineWorking')}>
          {mcpPhase === 'finishing'
            ? t('albumLupaOnlinePhaseFinish')
            : mcpPhase === 'uploading'
              ? t('albumLupaOnlinePhaseUpload')
              : t('albumLupaOnlinePhaseStart')}
        </Notice>
      )}
      {mcpDone && !mcpBusy && (
        <div className="album-lupa-online">
          <Notice tone="success" title={t('albumLupaOnlineDoneTitle')}>
            {mcpDone.hint} {t('albumLupaOnlineUploaded', { count: mcpDone.uploaded })}
          </Notice>
          {mcpDone.openUrl ? (
            <p>
              <a href={mcpDone.openUrl} target="_blank" rel="noreferrer">
                {t('albumLupaOnlineOpen')}
              </a>
            </p>
          ) : (
            <p className="album-export-hint">{t('albumLupaOnlineOpenFallback')}</p>
          )}
        </div>
      )}

      <div className="album" role="region" aria-label={t('albumBookLabel')}>
        <div
          ref={bookRef}
          className={single ? 'album-book album-book-single' : 'album-book'}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div
            key={viewKey}
            className={[
              'album-spread',
              shown.length > 1 ? 'album-spread-pair' : 'album-spread-solo',
              turn && `album-turn-${turn}`,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {shown.map((page, index) => (
              <AlbumSheet
                key={page?.key ?? `blank-${index}`}
                page={page}
                babyId={id}
                onOpenMedia={(slot, p) => setViewing({ slot, title: p.title })}
              />
            ))}
          </div>
        </div>

        <div className="album-controls">
          <Button
            variant="secondary"
            icon="chevronLeft"
            iconOnly
            aria-label={t('albumPrevPage')}
            title={t('albumPrevPage')}
            disabled={viewIndex <= 0}
            onClick={() => go(-1)}
          />
          <p className="album-indicator" aria-live="polite" aria-atomic="true">
            {indicator}
          </p>
          <Button
            variant="secondary"
            icon="chevronRight"
            iconOnly
            aria-label={t('albumNextPage')}
            title={t('albumNextPage')}
            disabled={viewIndex >= viewCount - 1}
            onClick={() => go(1)}
          />
        </div>
        {total > 1 && <p className="album-hint">{t('albumNavHint')}</p>}
      </div>

      {total <= 1 && (
        <EmptyState
          icon="star"
          title={t('milestonesTimelineEmpty')}
          body={t('albumEmptyHint')}
          action={
            <ButtonLink to={`/babies/${id}#milestones`} variant="primary" icon="star">
              {t('milestones')}
            </ButtonLink>
          }
        />
      )}

      {viewing && (
        <AlbumMediaViewer slot={viewing.slot} title={viewing.title} onClose={closeViewer} />
      )}

      <AlbumSharePanel babyId={id} />

      <ConfirmDialog
        open={mcpConfirmOpen}
        title={t('albumLupaOnlineConfirmTitle')}
        message={t('albumLupaOnlineConfirm')}
        confirmLabel={t('albumLupaOnlineConfirmAction')}
        onCancel={() => setMcpConfirmOpen(false)}
        onConfirm={() => {
          setMcpConfirmOpen(false)
          void exportLupaOnline()
        }}
      />
    </>
  )
}

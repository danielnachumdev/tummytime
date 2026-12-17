import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, type Baby, type Milestone } from '../api'
import { useRouteBaby } from '../babies'
import { AlbumBook } from '../components/AlbumBook'
import { AlbumMediaViewer } from '../components/AlbumMediaViewer'
import { AlbumSharePanel } from '../components/AlbumSharePanel'
import { Button, ButtonLink } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/Toast'
import {
  ALBUM_EXPORT_OPTIONS,
  type AlbumExportOptionId,
} from '../lib/albumExportOptions'
import { buildAlbumPages, type AlbumMediaSlot, type AlbumPage } from '../lib/albumLayout'
import './BabyAlbumPage.css'

export function BabyAlbumPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t } = useTranslation()
  const toast = useToast()
  useRouteBaby(id)
  const [searchParams, setSearchParams] = useSearchParams()
  const [baby, setBaby] = useState<Baby | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [error, setError] = useState('')
  const [pageIndex, setPageIndex] = useState(() => Math.max(0, Number(searchParams.get('page') || 1) - 1))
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
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const exportMenuId = useId()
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
  const total = pages.length
  const current = total ? Math.min(pageIndex, total - 1) : 0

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
                className="album-export-menu"
                role="menu"
                aria-label={t('albumExportMenuLabel')}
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
        <AlbumMediaViewer slot={viewing.slot} title={viewing.title} onClose={() => setViewing(null)} />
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

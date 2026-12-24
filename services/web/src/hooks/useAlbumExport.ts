import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type AlbumExportCatalogRow } from '../api'
import { errorMessage } from '../components/Feedback'
import { useToast } from '../components/Toast'
import { useTransferProgress } from './useTransferProgress'
import {
  albumExportOptionsFromCatalog,
  type AlbumExportOption,
  type AlbumExportOptionId,
} from '../lib/albumExportOptions'
import { lupaConnectorAvailable, lupaLocalhostOnly } from '../lib/lupaAvailability'
import { placeAnchoredMenu, type MenuPlacement } from '../pages/album/albumExportMenu'

export function useAlbumExport(id: number, rtl: boolean, total: number) {
  const { t } = useTranslation()
  const toast = useToast()
  const [exportBusy, setExportBusy] = useState(false)
  const transfer = useTransferProgress()
  const [exportError, setExportError] = useState('')
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [sharePanelOpen, setSharePanelOpen] = useState(false)
  const [exportOptions, setExportOptions] = useState<AlbumExportOption[]>([])
  const [lupaConnected, setLupaConnected] = useState(false)
  const [lupaOauthAvailable, setLupaOauthAvailable] = useState(true)
  const [lupaOnlyLocalhost, setLupaOnlyLocalhost] = useState(false)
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
  const [exportMenuPlacement, setExportMenuPlacement] = useState<MenuPlacement | null>(null)
  const anyExportBusy = exportBusy || mcpBusy

  async function exportLupa() {
    setExportBusy(true)
    setExportError('')
    setExportMenuOpen(false)
    try {
      const { blob, filename } = await api.exportAlbumEpb(id, { onProgress: transfer.onProgress })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(errorMessage(err, t('albumExportError')))
    } finally {
      transfer.clearProgress()
      setExportBusy(false)
    }
  }

  async function exportLupaOnline() {
    if (!lupaOauthAvailable) return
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

  const applyExportCatalog = useCallback(
    (
      catalog: AlbumExportCatalogRow[],
      lupa: { connected?: boolean; oauth_available?: boolean; availability?: string } | null,
    ) => {
      setExportOptions(albumExportOptionsFromCatalog(catalog))
      setLupaConnected(Boolean(lupa?.connected))
      setLupaOauthAvailable(lupaConnectorAvailable(lupa))
      setLupaOnlyLocalhost(lupaLocalhostOnly(lupa))
    },
    [],
  )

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

  return {
    exportError,
    exportProgress: transfer.progress,
    exportMenuOpen,
    setExportMenuOpen,
    sharePanelOpen,
    setSharePanelOpen,
    exportOptions,
    lupaConnected,
    lupaOauthAvailable,
    lupaLocalhostOnly: lupaOnlyLocalhost,
    mcpBusy,
    mcpConfirmOpen,
    setMcpConfirmOpen,
    mcpPhase,
    mcpDone,
    exportMenuRef,
    exportMenuPanelRef,
    exportMenuId,
    exportMenuPlacement,
    anyExportBusy,
    chooseExportOption,
    exportLupaOnline,
    applyExportCatalog,
  }
}

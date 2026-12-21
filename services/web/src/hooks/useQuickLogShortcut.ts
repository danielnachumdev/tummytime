import { useEffect, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { isQuickLogKind, type CareKind } from '../lib/careKinds'

/** Survives React Strict Mode remount so we neither drop nor double-fire a shortcut. */
let capturedShortcut: { kind: CareKind | null } | undefined

/**
 * Consumes `?quick=<careKind>` from the URL once (PWA manifest shortcuts) and
 * invokes `log` for the selected baby. Strips the param immediately so refresh
 * does not double-log.
 */
export function useQuickLogShortcut(
  babyId: number | null | undefined,
  ready: boolean,
  log: (kind: CareKind) => void | Promise<void>,
) {
  const navigate = useNavigate()

  useLayoutEffect(() => {
    if (capturedShortcut !== undefined) return
    const url = new URL(window.location.href)
    const raw = url.searchParams.get('quick')
    if (raw === null) {
      capturedShortcut = { kind: null }
      return
    }
    url.searchParams.delete('quick')
    const search = url.search
    window.history.replaceState(window.history.state, '', `${url.pathname}${search}${url.hash}`)
    capturedShortcut = { kind: isQuickLogKind(raw) ? raw : null }
    navigate({ pathname: url.pathname, search }, { replace: true })
  }, [navigate])

  useEffect(() => {
    if (!ready || capturedShortcut === undefined) return
    const kind = capturedShortcut.kind
    if (kind == null) return
    if (!babyId) {
      capturedShortcut = { kind: null }
      return
    }
    capturedShortcut = { kind: null }
    void log(kind)
  }, [babyId, ready, log])
}

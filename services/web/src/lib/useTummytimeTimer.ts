import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type TummytimeTimer } from '../api'
import { useToast } from '../components/Toast'
import { errorMessage } from '../components/Feedback'
import { parseApiDate } from './format'

function elapsedFrom(startedAt: string, nowMs: number): number {
  const started = parseApiDate(startedAt).getTime()
  return Math.max(0, Math.floor((nowMs - started) / 1000))
}

/** Shared family tummy-time timer: poll server state, tick elapsed locally. */
export function useTummytimeTimer(
  babyId: number | null | undefined,
  onLogged?: () => Promise<void> | void,
) {
  const { t } = useTranslation()
  const toast = useToast()
  const [timer, setTimer] = useState<TummytimeTimer | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!babyId) {
      setTimer(null)
      setElapsedSeconds(0)
      return
    }
    try {
      const status = await api.getTummytimeTimer(babyId)
      setTimer(status.timer)
      if (status.timer) {
        setElapsedSeconds(elapsedFrom(status.timer.started_at, Date.now()))
      } else {
        setElapsedSeconds(0)
      }
    } catch {
      /* keep last known; avoid toast spam while polling */
    }
  }, [babyId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!babyId) return
    const id = window.setInterval(() => {
      void refresh()
    }, 5000)
    return () => window.clearInterval(id)
  }, [babyId, refresh])

  useEffect(() => {
    if (!timer) return
    const id = window.setInterval(() => {
      setElapsedSeconds(elapsedFrom(timer.started_at, Date.now()))
    }, 1000)
    return () => window.clearInterval(id)
  }, [timer])

  const start = useCallback(async () => {
    if (!babyId) return
    setBusy(true)
    try {
      const next = await api.startTummytimeTimer(babyId)
      setTimer(next)
      setElapsedSeconds(0)
      toast({ message: t('tummytimeTimerStarted') })
    } catch (err) {
      const msg = errorMessage(err, t('genericError'))
      if (msg.toLowerCase().includes('already')) {
        toast({ tone: 'error', message: t('tummytimeTimerAlreadyRunning') })
        await refresh()
      } else {
        toast({ tone: 'error', message: msg })
      }
    } finally {
      setBusy(false)
    }
  }, [babyId, refresh, t, toast])

  const stop = useCallback(async () => {
    if (!babyId) return
    setBusy(true)
    try {
      const event = await api.stopTummytimeTimer(babyId)
      setTimer(null)
      setElapsedSeconds(0)
      await onLogged?.()
      toast({
        message: t('tummytimeTimerStopped', {
          duration: formatElapsedLabel(event.duration_seconds ?? 0),
        }),
        actionLabel: t('undo'),
        onAction: () => {
          void api
            .deleteEvent(babyId, event.id)
            .then(() => onLogged?.())
            .catch((err) => toast({ tone: 'error', message: errorMessage(err, t('genericError')) }))
        },
      })
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
      await refresh()
    } finally {
      setBusy(false)
    }
  }, [babyId, onLogged, refresh, t, toast])

  return { timer, elapsedSeconds, busy, start, stop, refresh }
}

export function formatElapsedLabel(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }
  return `${m}:${String(sec).padStart(2, '0')}`
}

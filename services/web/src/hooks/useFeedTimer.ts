import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FeedTimer, type FeedTimerKind } from '../api'
import { useToast } from '../components/Toast'
import { errorMessage } from '../components/Feedback'
import { formatElapsedLabel, parseApiDate } from '../lib/format'

function elapsedFrom(startedAt: string, nowMs: number): number {
  const started = parseApiDate(startedAt).getTime()
  return Math.max(0, Math.floor((nowMs - started) / 1000))
}

/** Shared family feed timer: poll server state, tick elapsed locally. */
export function useFeedTimer(
  babyId: number | null | undefined,
  onLogged?: () => Promise<void> | void,
) {
  const { t } = useTranslation()
  const toast = useToast()
  const [timer, setTimer] = useState<FeedTimer | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    if (!babyId) {
      setTimer(null)
      setElapsedSeconds(0)
      return
    }
    try {
      const status = await api.getFeedTimer(babyId)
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

  const start = useCallback(
    async (kind: FeedTimerKind, startedAtIso?: string) => {
      if (!babyId) return false
      setBusy(true)
      try {
        const next = await api.startFeedTimer(babyId, kind, startedAtIso)
        setTimer(next)
        setElapsedSeconds(elapsedFrom(next.started_at, Date.now()))
        await onLogged?.()
        toast({
          message: t('feedTimerStarted'),
          actionLabel: t('undo'),
          onAction: () => {
            void api
              .cancelFeedTimer(babyId)
              .then(() => {
                setTimer(null)
                setElapsedSeconds(0)
                return onLogged?.()
              })
              .catch((err) => toast({ tone: 'error', message: errorMessage(err, t('genericError')) }))
          },
        })
        return true
      } catch (err) {
        toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
        await refresh()
        return false
      } finally {
        setBusy(false)
      }
    },
    [babyId, onLogged, refresh, t, toast],
  )

  const stop = useCallback(
    async (opts?: { endedAtIso?: string; amount?: number; amountUnit?: string }) => {
      if (!babyId) return false
      setBusy(true)
      try {
        const result = await api.stopFeedTimer(babyId, {
          ...(opts?.endedAtIso ? { ended_at: opts.endedAtIso } : {}),
          ...(opts?.amount != null
            ? { amount: opts.amount, amount_unit: opts.amountUnit || 'ml' }
            : {}),
        })
        setTimer(null)
        setElapsedSeconds(0)
        await onLogged?.()
        toast({
          message: t('feedTimerStopped', {
            duration: formatElapsedLabel(result.duration_seconds ?? 0),
          }),
          actionLabel: t('undo'),
          onAction: () => {
            void api
              .deleteEvent(babyId, result.id)
              .then(() => onLogged?.())
              .catch((err) => toast({ tone: 'error', message: errorMessage(err, t('genericError')) }))
          },
        })
        return true
      } catch (err) {
        toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
        await refresh()
        return false
      } finally {
        setBusy(false)
      }
    },
    [babyId, onLogged, refresh, t, toast],
  )

  const cancel = useCallback(async () => {
    if (!babyId) return
    setBusy(true)
    try {
      await api.cancelFeedTimer(babyId)
      setTimer(null)
      setElapsedSeconds(0)
      await onLogged?.()
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
      await refresh()
    } finally {
      setBusy(false)
    }
  }, [babyId, onLogged, refresh, t, toast])

  return { timer, elapsedSeconds, busy, start, stop, cancel, refresh }
}

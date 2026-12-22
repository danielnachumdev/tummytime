import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FeedLoggingMode, type FeedTimerKind } from '../api'
import { useToast } from '../components/Toast'
import { errorMessage } from '../components/Feedback'
import { careKindMeta, isFeedKind, type CareKind } from '../lib/careKinds'

type QuickLogTimers = {
  onStartTummytimeTimer?: () => Promise<void> | void
  onStartSleepTimer?: (startedAtIso?: string) => Promise<boolean | void> | boolean | void
  onStopSleepTimer?: (endedAtIso?: string) => Promise<boolean | void> | boolean | void
  sleepRunning?: boolean
  feedLogging?: FeedLoggingMode
  feedRunningKind?: FeedTimerKind | null
  onStartFeedTimer?: (
    kind: FeedTimerKind,
    startedAtIso?: string,
  ) => Promise<boolean | void> | boolean | void
  onStopFeedTimer?: (endedAtIso?: string) => Promise<boolean | void> | boolean | void
}

/** Logs a care event, then offers an undo toast. Timers start shared sessions. */
export function useQuickLog(
  babyId: number | null | undefined,
  onChange: () => Promise<void> | void,
  onStartTummytimeTimerOrTimers?: (() => Promise<void> | void) | QuickLogTimers,
) {
  const timers: QuickLogTimers =
    typeof onStartTummytimeTimerOrTimers === 'function'
      ? { onStartTummytimeTimer: onStartTummytimeTimerOrTimers }
      : (onStartTummytimeTimerOrTimers ?? {})
  const onStartTummytimeTimer = timers.onStartTummytimeTimer
  const onStartSleepTimer = timers.onStartSleepTimer
  const onStopSleepTimer = timers.onStopSleepTimer
  const sleepRunning = Boolean(timers.sleepRunning)
  const feedLogging = timers.feedLogging ?? 'timestamp'
  const feedRunningKind = timers.feedRunningKind ?? null
  const onStartFeedTimer = timers.onStartFeedTimer
  const onStopFeedTimer = timers.onStopFeedTimer
  const { t } = useTranslation()
  const toast = useToast()
  const [busyKind, setBusyKind] = useState<CareKind | null>(null)

  const log = useCallback(
    async (kind: CareKind, recordedAtIso?: string) => {
      if (!babyId) return false
      const meta = careKindMeta(kind)
      if (kind === 'tummytime' && meta?.startsTimer) {
        setBusyKind(kind)
        try {
          await onStartTummytimeTimer?.()
          return true
        } finally {
          setBusyKind(null)
        }
      }
      if (kind === 'sleep') {
        setBusyKind(kind)
        try {
          const started = await onStartSleepTimer?.(recordedAtIso)
          return started !== false
        } finally {
          setBusyKind(null)
        }
      }
      if (kind === 'wakeup' && sleepRunning) {
        setBusyKind(kind)
        try {
          const stopped = await onStopSleepTimer?.(recordedAtIso)
          return stopped !== false
        } finally {
          setBusyKind(null)
        }
      }
      if (isFeedKind(kind) && (feedLogging === 'timer' || feedRunningKind != null)) {
        setBusyKind(kind)
        try {
          if (feedRunningKind === kind) {
            const stopped = await onStopFeedTimer?.(recordedAtIso)
            return stopped !== false
          }
          const started = await onStartFeedTimer?.(kind, recordedAtIso)
          return started !== false
        } finally {
          setBusyKind(null)
        }
      }
      setBusyKind(kind)
      try {
        const event = await api.createEvent(babyId, {
          kind,
          ...(recordedAtIso ? { recorded_at: recordedAtIso } : {}),
        })
        await onChange()
        toast({
          message: t('loggedKind', { kind: meta ? t(meta.labelKey) : kind }),
          actionLabel: t('undo'),
          onAction: () => {
            void api
              .deleteEvent(babyId, event.id)
              .then(onChange)
              .catch((err) => toast({ tone: 'error', message: errorMessage(err, t('genericError')) }))
          },
        })
        return true
      } catch (err) {
        toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
        return false
      } finally {
        setBusyKind(null)
      }
    },
    [
      babyId,
      feedLogging,
      feedRunningKind,
      onChange,
      onStartFeedTimer,
      onStartSleepTimer,
      onStartTummytimeTimer,
      onStopFeedTimer,
      onStopSleepTimer,
      sleepRunning,
      t,
      toast,
    ],
  )

  return { busyKind, log }
}

import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type FeedTimerKind } from '../api'
import { useToast } from '../components/Toast'
import { errorMessage } from '../components/Feedback'
import { careKindMeta, isNursingKind, type CareKind } from '../lib/careKinds'

type QuickLogTimers = {
  onStartTummytimeTimer?: () => Promise<void> | void
  onStartSleepTimer?: (startedAtIso?: string) => Promise<boolean | void> | boolean | void
  onStopSleepTimer?: (endedAtIso?: string) => Promise<boolean | void> | boolean | void
  sleepRunning?: boolean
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
  const feedRunningKind = timers.feedRunningKind ?? null
  const onStartFeedTimer = timers.onStartFeedTimer
  const onStopFeedTimer = timers.onStopFeedTimer
  const { t } = useTranslation()
  const toast = useToast()
  const [busyKind, setBusyKind] = useState<CareKind | null>(null)

  const log = useCallback(
    async (
      kind: CareKind,
      recordedAtIso?: string,
      details?: { amount: number; amount_unit?: string | null },
    ) => {
      if (!babyId) return false
      const meta = careKindMeta(kind)
      if (kind === 'feed_bottle' && feedRunningKind !== 'feed_bottle') {
        if (!(details?.amount != null && details.amount > 0)) return false
      }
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
      if (isNursingKind(kind) || feedRunningKind === kind) {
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
          ...(kind === 'feed_bottle' && details
            ? { amount: details.amount, amount_unit: details.amount_unit || 'ml' }
            : {}),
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

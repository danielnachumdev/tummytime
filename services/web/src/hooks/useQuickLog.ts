import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useToast } from '../components/Toast'
import { errorMessage } from '../components/Feedback'
import { careKindMeta, type CareKind } from '../lib/careKinds'

/** Logs a care event, then offers an undo toast. Tummytime starts the shared timer. */
export function useQuickLog(
  babyId: number | null | undefined,
  onChange: () => Promise<void> | void,
  onStartTummytimeTimer?: () => Promise<void> | void,
) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busyKind, setBusyKind] = useState<CareKind | null>(null)

  const log = useCallback(
    async (kind: CareKind, recordedAtIso?: string) => {
      if (!babyId) return
      const meta = careKindMeta(kind)
      if (meta?.startsTimer) {
        setBusyKind(kind)
        try {
          await onStartTummytimeTimer?.()
        } finally {
          setBusyKind(null)
        }
        return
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
      } catch (err) {
        toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
      } finally {
        setBusyKind(null)
      }
    },
    [babyId, onChange, onStartTummytimeTimer, t, toast],
  )

  return { busyKind, log }
}

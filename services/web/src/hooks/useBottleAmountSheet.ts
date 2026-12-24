import { useCallback, useState } from 'react'
import { api, type CareEvent } from '../api'
import { lastBottlePrefill } from '../lib/bottleAmount'

type SwitchAfter = { kind: 'feed_left' | 'feed_right'; recordedAtIso?: string } | null

export function useBottleAmountSheet(babyId: number | null | undefined, events?: CareEvent[]) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState('ml')
  const [recordedAtIso, setRecordedAtIso] = useState<string | undefined>()
  const [stopTimer, setStopTimer] = useState(false)
  const [switchAfter, setSwitchAfter] = useState<SwitchAfter>(null)

  const openSheet = useCallback(
    async (opts?: {
      recordedAtIso?: string
      stopTimer?: boolean
      switchAfter?: SwitchAfter
    }) => {
      if (!babyId) return
      let rows = events
      if (!rows) {
        try {
          rows = await api.listEvents(babyId)
        } catch {
          rows = []
        }
      }
      const prefill = lastBottlePrefill(rows)
      setAmount(prefill.amount)
      setUnit(prefill.unit)
      setRecordedAtIso(opts?.recordedAtIso)
      setStopTimer(Boolean(opts?.stopTimer))
      setSwitchAfter(opts?.switchAfter ?? null)
      setOpen(true)
    },
    [babyId, events],
  )

  const close = useCallback(() => {
    setOpen(false)
    setSwitchAfter(null)
    setStopTimer(false)
  }, [])

  return {
    open,
    amount,
    unit,
    recordedAtIso,
    stopTimer,
    switchAfter,
    openSheet,
    close,
  }
}

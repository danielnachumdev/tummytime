import { useCallback, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Measurement } from '../api'
import { errorMessage } from '../components/Feedback'
import { useToast } from '../components/Toast'
import {
  isNoonUtcTimestamp,
  measurementRecordedAtPayload,
  parseApiDate,
  toDateInputValue,
  toTimeInputValue,
  toUtcDateInputValue,
} from '../lib/format'
import type { ConfirmOptions } from './useConfirmDialog'

export function useMeasurementForm(
  id: number,
  load: () => Promise<void>,
  confirm: (options: ConfirmOptions) => Promise<boolean>,
  setError: (message: string) => void,
) {
  const { t } = useTranslation()
  const toast = useToast()
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')
  const [head, setHead] = useState('')
  const [notes, setNotes] = useState('')
  const [recordedDate, setRecordedDate] = useState(() => toDateInputValue())
  const [recordedTime, setRecordedTime] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [measureFormOpen, setMeasureFormOpen] = useState(false)
  const [showAllMeasurements, setShowAllMeasurements] = useState(false)

  const resetMeasureForm = useCallback(() => {
    setWeight('')
    setHeight('')
    setHead('')
    setNotes('')
    setRecordedDate(toDateInputValue())
    setRecordedTime('')
    setEditingId(null)
    setMeasureFormOpen(false)
  }, [])

  function openAdd() {
    setWeight('')
    setHeight('')
    setHead('')
    setNotes('')
    setRecordedDate(toDateInputValue())
    setRecordedTime('')
    setEditingId(null)
    setMeasureFormOpen(true)
  }

  function startEdit(m: Measurement) {
    setMeasureFormOpen(false)
    setEditingId(m.id)
    setWeight(m.weight_kg != null ? String(m.weight_kg) : '')
    setHeight(m.height_cm != null ? String(m.height_cm) : '')
    setHead(m.head_cm != null ? String(m.head_cm) : '')
    setNotes(m.notes ?? '')
    const at = parseApiDate(m.recorded_at)
    const dateOnly = isNoonUtcTimestamp(m.recorded_at)
    setRecordedDate(dateOnly ? toUtcDateInputValue(at) : toDateInputValue(at))
    setRecordedTime(dateOnly ? '' : toTimeInputValue(at))
    requestAnimationFrame(() => {
      document.getElementById(`measurement-${m.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    })
  }

  async function onMeasure(e: FormEvent) {
    e.preventDefault()
    if (!weight && !height && !head) return
    if (!recordedDate.trim()) return
    setSaving(true)
    setError('')
    const payload = {
      weight_kg: weight ? Number(weight) : null,
      height_cm: height ? Number(height) : null,
      head_cm: head ? Number(head) : null,
      recorded_at: measurementRecordedAtPayload(recordedDate, recordedTime),
      notes: notes.trim() ? notes.trim() : null,
    }
    try {
      if (editingId != null) {
        await api.updateMeasurement(id, editingId, payload)
        toast({ message: t('measurementUpdated') })
      } else {
        await api.createMeasurement(id, {
          weight_kg: payload.weight_kg ?? undefined,
          height_cm: payload.height_cm ?? undefined,
          head_cm: payload.head_cm ?? undefined,
          recorded_at: payload.recorded_at,
          notes: payload.notes ?? undefined,
        })
        toast({ message: t('measurementSaved') })
      }
      resetMeasureForm()
      await load()
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
    } finally {
      setSaving(false)
    }
  }

  async function removeMeasurement(m: Measurement) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeleteMeasurement'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    setError('')
    try {
      await api.deleteMeasurement(id, m.id)
      if (editingId === m.id) resetMeasureForm()
      await load()
      toast({ message: t('measurementDeleted') })
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
    }
  }

  return {
    weight,
    height,
    head,
    notes,
    recordedDate,
    recordedTime,
    editingId,
    saving,
    measureFormOpen,
    showAllMeasurements,
    setWeight,
    setHeight,
    setHead,
    setNotes,
    setRecordedDate,
    setRecordedTime,
    setShowAllMeasurements,
    resetMeasureForm,
    openAdd,
    startEdit,
    onMeasure,
    removeMeasurement,
  }
}

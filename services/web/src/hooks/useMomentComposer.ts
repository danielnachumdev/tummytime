import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  api,
  type CatalogMilestone,
  type Milestone,
  type MilestoneKind,
} from '../api'
import { errorMessage } from '../components/Feedback'
import { useToast } from '../components/Toast'
import { parseApiDate, toDateInputValue } from '../lib/format'
import type { ConfirmOptions } from './useConfirmDialog'
import { AGE_BANDS, ageBandFor, type AgeBand } from '../pages/baby-detail/catalogLabels'

type MomentKind = MilestoneKind

export function useMomentComposer(
  id: number,
  lang: string,
  load: () => Promise<void>,
  confirm: (options: ConfirmOptions) => Promise<boolean>,
  setError: (message: string) => void,
  milestones: Milestone[],
  catalog: CatalogMilestone[],
  memoryCatalog: CatalogMilestone[],
) {
  const { t } = useTranslation()
  const toast = useToast()
  const [momentKind, setMomentKind] = useState<MomentKind>('developmental')
  const [addingMoment, setAddingMoment] = useState(false)
  const [editingMilestoneId, setEditingMilestoneId] = useState<number | null>(null)
  const [addingCustomMemory, setAddingCustomMemory] = useState(false)
  const [msTitle, setMsTitle] = useState('')
  const [msDate, setMsDate] = useState(() => toDateInputValue())
  const [msNotes, setMsNotes] = useState('')
  const [msSaving, setMsSaving] = useState(false)
  const isMemory = momentKind === 'memory'

  const resetMilestoneForm = useCallback(() => {
    setEditingMilestoneId(null)
    setAddingCustomMemory(false)
    setMsTitle('')
    setMsDate(toDateInputValue())
    setMsNotes('')
  }, [])

  const closeMomentComposer = useCallback(() => {
    resetMilestoneForm()
    setAddingMoment(false)
  }, [resetMilestoneForm])

  async function addCatalog(item: CatalogMilestone) {
    const title = lang === 'he' ? item.title_he : item.title_en
    try {
      await api.createMilestone(id, {
        title,
        kind: momentKind,
        catalog_key: item.key,
        achieved_at: new Date().toISOString().slice(0, 10),
      })
      await load()
      toast({
        message: t(isMemory ? 'memoryAdded' : 'milestoneAdded', { title }),
      })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }

  function startEditMilestone(m: Milestone) {
    setAddingMoment(false)
    setAddingCustomMemory(false)
    setEditingMilestoneId(m.id)
    setMomentKind(m.kind === 'memory' ? 'memory' : 'developmental')
    setMsTitle(m.title)
    setMsDate(m.achieved_at ?? toDateInputValue())
    setMsNotes(m.notes ?? '')
    requestAnimationFrame(() => {
      document.getElementById(`milestone-${m.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    })
  }

  function startAddCustomMemory() {
    setEditingMilestoneId(null)
    setAddingCustomMemory(true)
    setAddingMoment(true)
    setMsTitle('')
    setMsDate(toDateInputValue())
    setMsNotes('')
    setMomentKind('memory')
    document.getElementById('milestones')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function startAddMoment() {
    resetMilestoneForm()
    setAddingMoment(true)
    document.getElementById('milestones')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function cancelCustomMemory() {
    setAddingCustomMemory(false)
    setMsTitle('')
    setMsNotes('')
  }

  async function onSaveMilestone(e: FormEvent) {
    e.preventDefault()
    const title = msTitle.trim()
    if (!title) return
    setMsSaving(true)
    setError('')
    try {
      if (editingMilestoneId != null) {
        await api.updateMilestone(id, editingMilestoneId, {
          title,
          achieved_at: msDate.trim() || null,
          notes: msNotes.trim() ? msNotes.trim() : null,
        })
        toast({ message: t(isMemory ? 'memoryUpdated' : 'milestoneUpdated') })
      } else if (addingCustomMemory) {
        await api.createMilestone(id, {
          title,
          kind: 'memory',
          achieved_at: msDate.trim() || undefined,
          notes: msNotes.trim() ? msNotes.trim() : undefined,
        })
        toast({ message: t('memoryAdded', { title }) })
        setAddingMoment(false)
      } else {
        return
      }
      resetMilestoneForm()
      await load()
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
    } finally {
      setMsSaving(false)
    }
  }

  async function removeMilestone(m: Milestone) {
    const memory = m.kind === 'memory'
    const ok = await confirm({
      title: t('delete'),
      message: t(memory ? 'confirmDeleteMemory' : 'confirmDeleteMilestone'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    setError('')
    try {
      await api.deleteMilestone(id, m.id)
      if (editingMilestoneId === m.id) resetMilestoneForm()
      await load()
      toast({ message: t(memory ? 'memoryDeleted' : 'milestoneDeleted') })
    } catch (err) {
      toast({ tone: 'error', message: errorMessage(err, t('genericError')) })
    }
  }

  const activeCatalog = isMemory ? memoryCatalog : catalog
  const kindMilestones = useMemo(
    () => milestones.filter((m) => (m.kind ?? 'developmental') === momentKind),
    [milestones, momentKind],
  )
  const achievedKeys = useMemo(
    () => new Set(kindMilestones.map((m) => m.catalog_key).filter(Boolean)),
    [kindMilestones],
  )
  const upcoming = useMemo(
    () =>
      activeCatalog
        .filter((c) => !achievedKeys.has(c.key))
        .slice()
        .sort((a, b) => a.typical_days_from - b.typical_days_from || a.key.localeCompare(b.key)),
    [activeCatalog, achievedKeys],
  )
  const catalogByBand = useMemo(() => {
    const groups: { band: AgeBand; items: CatalogMilestone[] }[] = []
    for (const band of AGE_BANDS) {
      const items = upcoming.filter((item) => ageBandFor(item.typical_days_from).key === band.key)
      if (items.length) groups.push({ band, items })
    }
    return groups
  }, [upcoming])
  const timelineMilestones = useMemo(
    () =>
      kindMilestones
        .filter((m) => m.achieved_at)
        .slice()
        .sort((a, b) => {
          const aTime = parseApiDate(a.achieved_at!).getTime()
          const bTime = parseApiDate(b.achieved_at!).getTime()
          if (aTime !== bTime) return aTime - bTime
          return a.id - b.id
        }),
    [kindMilestones],
  )

  return {
    momentKind,
    setMomentKind,
    addingMoment,
    setAddingMoment,
    editingMilestoneId,
    addingCustomMemory,
    msTitle,
    msDate,
    msNotes,
    msSaving,
    isMemory,
    setMsTitle,
    setMsDate,
    setMsNotes,
    resetMilestoneForm,
    closeMomentComposer,
    addCatalog,
    startEditMilestone,
    startAddCustomMemory,
    startAddMoment,
    cancelCustomMemory,
    onSaveMilestone,
    removeMilestone,
    upcoming,
    catalogByBand,
    timelineMilestones,
  }
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  api,
  mediaPreviewUrl,
  type Baby,
  type CatalogMilestone,
  type Measurement,
  type Milestone,
  type MilestoneKind,
  type MilestoneMedia,
  type Tip,
} from '../api'
import {
  overallMediaUploadRatio,
  type MediaUploadProgress,
} from '../lib/mediaUpload'
import { useBabies, useRouteBaby } from '../babies'
import { Badge } from '../components/Badge'
import { BabyAvatar } from '../components/BabyAvatar'
import { BabyAvatarField } from '../components/BabyAvatarField'
import { Button, ButtonLink } from '../components/Button'
import { FieldRow, TextField } from '../components/Field'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { SegmentedControl } from '../components/SegmentedControl'
import { StatGrid, StatTile } from '../components/StatTile'
import { TipCard } from '../components/TipCard'
import { useToast } from '../components/Toast'
import {
  ageDaysAt,
  formatAge,
  formatDate,
  isNoonUtcTimestamp,
  measurementRecordedAtPayload,
  parseApiDate,
  toDateInputValue,
  toTimeInputValue,
  toUtcDateInputValue,
} from '../lib/format'
import { useConfirmDialog } from '../lib/useConfirmDialog'
import './BabyDetailPage.css'

type MomentKind = MilestoneKind

const MEASUREMENT_HISTORY_PREVIEW = 3

type AgeBand = {
  key: string
  from: number
  to: number
  labelKey: string
}

const AGE_BANDS: AgeBand[] = [
  { key: '0_3', from: 0, to: 90, labelKey: 'catalogAgeBand0_3' },
  { key: '3_6', from: 90, to: 180, labelKey: 'catalogAgeBand3_6' },
  { key: '6_9', from: 180, to: 270, labelKey: 'catalogAgeBand6_9' },
  { key: '9_12', from: 270, to: 365, labelKey: 'catalogAgeBand9_12' },
  { key: '12_18', from: 365, to: 548, labelKey: 'catalogAgeBand12_18' },
  { key: '18_24', from: 548, to: 730, labelKey: 'catalogAgeBand18_24' },
  { key: '24plus', from: 730, to: Number.POSITIVE_INFINITY, labelKey: 'catalogAgeBand24plus' },
]

function typicalRangeLabel(fromDays: number, toDays: number, t: TFunction): string {
  if (toDays < 180) {
    return t('typicalWeeks', {
      from: Math.round(fromDays / 7),
      to: Math.round(toDays / 7),
    })
  }
  return t('typicalMonths', {
    from: Math.max(1, Math.round(fromDays / 30.4375)),
    to: Math.round(toDays / 30.4375),
  })
}

function categoryLabel(category: string, t: TFunction): string {
  switch (category) {
    case 'motor':
      return t('categoryMotor')
    case 'language':
      return t('categoryLanguage')
    case 'food':
      return t('categoryFood')
    case 'social':
      return t('categorySocial')
    case 'arrival':
      return t('categoryArrival')
    case 'people':
      return t('categoryPeople')
    case 'outings':
      return t('categoryOutings')
    case 'everyday':
      return t('categoryEveryday')
    case 'celebrations':
      return t('categoryCelebrations')
    case 'firsts_home':
      return t('categoryFirstsHome')
    default:
      return category
  }
}

function ageBandFor(daysFrom: number): AgeBand {
  return AGE_BANDS.find((band) => daysFrom >= band.from && daysFrom < band.to) ?? AGE_BANDS[AGE_BANDS.length - 1]
}

function notesSnippet(notes: string | null | undefined, max = 90): string | null {
  if (!notes?.trim()) return null
  const trimmed = notes.trim().replace(/\s+/g, ' ')
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1).trimEnd()}…`
}

function mediaKind(contentType: string): 'image' | 'video' | 'audio' | 'other' {
  if (contentType.startsWith('image/')) return 'image'
  if (contentType.startsWith('video/')) return 'video'
  if (contentType.startsWith('audio/')) return 'audio'
  return 'other'
}

function MilestoneMediaGallery({
  babyId,
  milestone,
  onChanged,
  editMode = false,
}: {
  babyId: number
  milestone: Milestone
  onChanged: () => Promise<void>
  /** Reorder / delete / album / upload chrome — only while the parent event is editing. */
  editMode?: boolean
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState<{
    index: number
    total: number
    phase: MediaUploadProgress['phase']
    ratio: number | null
  } | null>(null)
  const [preview, setPreview] = useState<MilestoneMedia | null>(null)

  const media = [...(milestone.media ?? [])].sort(
    (a, b) => a.sort_index - b.sort_index || a.id - b.id,
  )

  const uploadPercent =
    upload == null
      ? 0
      : Math.round(
          overallMediaUploadRatio(upload.index, upload.total, upload.phase, upload.ratio) * 100,
        )

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length || busy) return
    setBusy(true)
    setUpload({ index: 0, total: files.length, phase: 'preparing', ratio: null })
    const wasUndated = !milestone.achieved_at
    let softDated = false
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        setUpload({ index: i, total: files.length, phase: 'preparing', ratio: null })
        const uploaded = await api.uploadMilestoneMedia(babyId, milestone.id, file, {
          onProgress: (progress) => {
            setUpload({
              index: i,
              total: files.length,
              phase: progress.phase,
              ratio: progress.ratio,
            })
          },
        })
        if (wasUndated && uploaded.taken_at) softDated = true
      }
      await onChanged()
      toast({
        message: softDated ? t('milestoneDatedFromPhoto') : t('milestoneMediaAdded'),
      })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setUpload(null)
      setBusy(false)
    }
  }

  async function onRemove(item: MilestoneMedia) {
    const ok = await confirm({
      title: t('delete'),
      message: t('confirmDeleteMilestoneMedia'),
      confirmLabel: t('delete'),
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await api.deleteMilestoneMedia(babyId, milestone.id, item.id)
      if (preview?.id === item.id) setPreview(null)
      await onChanged()
      toast({ message: t('milestoneMediaRemoved') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function onMove(item: MilestoneMedia, direction: -1 | 1) {
    const idx = media.findIndex((row) => row.id === item.id)
    const swap = idx + direction
    if (idx < 0 || swap < 0 || swap >= media.length) return
    const ids = media.map((row) => row.id)
    ;[ids[idx], ids[swap]] = [ids[swap], ids[idx]]
    setBusy(true)
    try {
      await api.reorderMilestoneMedia(babyId, milestone.id, ids)
      await onChanged()
      toast({ message: t('mediaReordered') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function onToggleAlbum(item: MilestoneMedia) {
    const next = !item.include_in_album
    setBusy(true)
    try {
      await api.updateMilestoneMedia(babyId, milestone.id, item.id, {
        include_in_album: next,
      })
      await onChanged()
      toast({
        message: next ? t('mediaIncludedInAlbum') : t('mediaExcludedFromAlbum'),
      })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="milestone-media">
      {media.length > 0 && (
        <div className="milestone-media-grid" role="list">
          {media.map((item, index) => {
            const kind = mediaKind(item.content_type)
            const inAlbum = item.include_in_album !== false
            return (
              <div
                key={item.id}
                className={['milestone-media-item', !inAlbum && 'is-album-excluded']
                  .filter(Boolean)
                  .join(' ')}
                role="listitem"
              >
                {kind === 'image' ? (
                  <button
                    type="button"
                    className="milestone-media-thumb"
                    onClick={() => setPreview(item)}
                    aria-label={item.original_filename || t('milestoneMediaView')}
                  >
                    <img src={mediaPreviewUrl(item)} alt="" loading="lazy" />
                  </button>
                ) : kind === 'video' ? (
                  <video className="milestone-media-player" src={item.content_url} controls playsInline />
                ) : kind === 'audio' ? (
                  <audio className="milestone-media-audio" src={item.content_url} controls />
                ) : (
                  <a className="milestone-media-file" href={item.content_url} target="_blank" rel="noreferrer">
                    {item.original_filename || t('milestoneMediaFile')}
                  </a>
                )}
                {!inAlbum && (
                  <span className="milestone-media-album-badge">{t('mediaAlbumExcludedBadge')}</span>
                )}
                {editMode && (
                  <>
                    <div className="milestone-media-order">
                      <button
                        type="button"
                        className="milestone-media-order-btn"
                        onClick={() => void onMove(item, -1)}
                        disabled={busy || index === 0}
                        aria-label={t('moveMediaEarlier')}
                      >
                        <Icon name="chevronLeft" size={14} />
                      </button>
                      <button
                        type="button"
                        className="milestone-media-order-btn"
                        onClick={() => void onMove(item, 1)}
                        disabled={busy || index === media.length - 1}
                        aria-label={t('moveMediaLater')}
                      >
                        <Icon name="chevronRight" size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className={[
                        'milestone-media-album-toggle',
                        inAlbum ? 'is-included' : 'is-excluded',
                      ].join(' ')}
                      onClick={() => void onToggleAlbum(item)}
                      disabled={busy}
                      aria-pressed={inAlbum}
                      aria-label={inAlbum ? t('excludeMediaFromAlbum') : t('includeMediaInAlbum')}
                      title={inAlbum ? t('excludeMediaFromAlbum') : t('includeMediaInAlbum')}
                    >
                      <Icon name="book" size={14} />
                    </button>
                    <button
                      type="button"
                      className="milestone-media-remove"
                      onClick={() => void onRemove(item)}
                      disabled={busy}
                      aria-label={t('removeMilestoneMedia')}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
      {editMode && (
        <div className="milestone-media-actions">
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*,audio/*"
            multiple
            hidden
            disabled={busy}
            onChange={(e) => void onPick(e)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon="upload"
            busy={busy}
            onClick={() => {
              if (!busy) inputRef.current?.click()
            }}
          >
            {upload ? t('mediaUploading') : t('attachMilestoneMedia')}
          </Button>
          {upload && (
            <div
              className="milestone-media-upload"
              role="status"
              aria-live="polite"
              aria-busy="true"
            >
              <span className="spinner" aria-hidden="true" />
              <div className="milestone-media-upload-body">
                <p className="milestone-media-upload-label">
                  {upload.phase === 'preparing'
                    ? t('mediaUploadPreparing')
                    : t('mediaUploadUploading')}
                  {upload.total > 1
                    ? ` · ${t('mediaUploadFileOf', {
                        current: upload.index + 1,
                        total: upload.total,
                      })}`
                    : null}
                </p>
                <div
                  className="milestone-media-upload-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={uploadPercent}
                  aria-label={t('mediaUploading')}
                >
                  <div
                    className={[
                      'milestone-media-upload-fill',
                      uploadPercent === 0 &&
                        (upload.phase === 'preparing' || upload.ratio == null) &&
                        'is-indeterminate',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={
                      uploadPercent === 0 &&
                      (upload.phase === 'preparing' || upload.ratio == null)
                        ? undefined
                        : { width: `${Math.max(uploadPercent, 2)}%` }
                    }
                  />
                </div>
              </div>
            </div>
          )}
          {!upload && <p className="field-hint">{t('milestoneMediaHint')}</p>}
        </div>
      )}
      {preview && mediaKind(preview.content_type) === 'image' && (
        <div
          className="milestone-media-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={t('milestoneMediaView')}
          onClick={() => setPreview(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPreview(null)
          }}
        >
          <img src={preview.content_url} alt={preview.original_filename || ''} />
          <Button type="button" variant="secondary" icon="x" onClick={() => setPreview(null)}>
            {t('close')}
          </Button>
        </div>
      )}
      {confirmDialog}
    </div>
  )
}

export function BabyDetailPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { refresh } = useBabies()
  const { hash } = useLocation()
  useRouteBaby(id)
  const [baby, setBaby] = useState<Baby | null>(null)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [catalog, setCatalog] = useState<CatalogMilestone[]>([])
  const [memoryCatalog, setMemoryCatalog] = useState<CatalogMilestone[]>([])
  const [tips, setTips] = useState<Tip[]>([])
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')
  const [notes, setNotes] = useState('')
  const [recordedDate, setRecordedDate] = useState(() => toDateInputValue())
  const [recordedTime, setRecordedTime] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [editingAvatar, setEditingAvatar] = useState(false)
  const [error, setError] = useState('')
  const [momentKind, setMomentKind] = useState<MomentKind>('developmental')
  const [addingMoment, setAddingMoment] = useState(false)
  const [measureFormOpen, setMeasureFormOpen] = useState(false)
  const [showAllMeasurements, setShowAllMeasurements] = useState(false)
  const [editingMilestoneId, setEditingMilestoneId] = useState<number | null>(null)
  const [addingCustomMemory, setAddingCustomMemory] = useState(false)
  const [msTitle, setMsTitle] = useState('')
  const [msDate, setMsDate] = useState(() => toDateInputValue())
  const [msNotes, setMsNotes] = useState('')
  const [msSaving, setMsSaving] = useState(false)
  const lang = i18n.language
  const isMemory = momentKind === 'memory'

  const resetMeasureForm = useCallback(() => {
    setWeight('')
    setHeight('')
    setNotes('')
    setRecordedDate(toDateInputValue())
    setRecordedTime('')
    setEditingId(null)
    setMeasureFormOpen(false)
  }, [])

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

  const load = useCallback(async () => {
    try {
      const [b, m, ms, cat, memCat, tipList] = await Promise.all([
        api.getBaby(id),
        api.listMeasurements(id),
        api.listMilestones(id),
        api.milestoneCatalog(),
        api.memoryCatalog(),
        api.listTips(id, lang),
      ])
      setBaby(b)
      setMeasurements(m)
      setMilestones(ms)
      setCatalog(cat)
      setMemoryCatalog(memCat)
      setTips(tipList)
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, lang, t])

  useEffect(() => {
    void load()
  }, [load])

  function startEdit(m: Measurement) {
    setMeasureFormOpen(false)
    setEditingId(m.id)
    setWeight(m.weight_kg != null ? String(m.weight_kg) : '')
    setHeight(m.height_cm != null ? String(m.height_cm) : '')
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
    if (!weight && !height) return
    if (!recordedDate.trim()) return
    setSaving(true)
    setError('')
    const payload = {
      weight_kg: weight ? Number(weight) : null,
      height_cm: height ? Number(height) : null,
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

  async function uploadAvatar(file: File) {
    setAvatarBusy(true)
    setError('')
    try {
      const updated = await api.uploadBabyAvatar(id, file)
      setBaby(updated)
      await refresh()
      toast({ message: t('photoUpdated') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setAvatarBusy(false)
    }
  }

  async function removeAvatar() {
    setAvatarBusy(true)
    setError('')
    try {
      const updated = await api.deleteBabyAvatar(id)
      setBaby(updated)
      await refresh()
      toast({ message: t('photoRemoved') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setAvatarBusy(false)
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

  const focusMilestoneId = Number(/^#milestone-(\d+)$/.exec(hash)?.[1] ?? NaN) || null
  const scrolledHash = useRef<string | null>(null)

  useEffect(() => {
    if (focusMilestoneId == null) return
    const focused = milestones.find((m) => m.id === focusMilestoneId)
    if (focused) setMomentKind(focused.kind === 'memory' ? 'memory' : 'developmental')
    setAddingMoment(false)
  }, [focusMilestoneId, milestones])

  useEffect(() => {
    if (hash === '#memories') setMomentKind('memory')
    if (hash === '#profile-photo') setEditingAvatar(true)
  }, [hash])

  useEffect(() => {
    if (!hash || scrolledHash.current === hash || !baby) return
    const target =
      focusMilestoneId != null
        ? `milestone-${focusMilestoneId}`
        : hash === '#milestones' || hash === '#memories'
          ? 'milestones'
          : hash === '#profile-photo'
            ? 'profile-photo'
            : hash === '#growth'
              ? 'growth'
              : null
    if (!target) return
    const el = document.getElementById(target)
    if (!el) return
    scrolledHash.current = hash
    el.scrollIntoView({ behavior: 'smooth', block: focusMilestoneId != null ? 'center' : 'start' })
  }, [hash, focusMilestoneId, baby, timelineMilestones, editingAvatar])

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const latest = measurements.reduce<{ weight?: Measurement; height?: Measurement }>((acc, m) => {
    if (m.weight_kg != null && !acc.weight) acc.weight = m
    if (m.height_cm != null && !acc.height) acc.height = m
    return acc
  }, {})
  const relevantTips = tips.filter((tip) => tip.days_from <= baby.age_days && tip.days_to >= baby.age_days)
  const featuredTip = relevantTips[0] ?? tips[0] ?? null
  const visibleMeasurements = showAllMeasurements
    ? measurements
    : measurements.slice(0, MEASUREMENT_HISTORY_PREVIEW)
  const hasHiddenMeasurements = measurements.length > MEASUREMENT_HISTORY_PREVIEW

  return (
    <>
      <PageHeader
        eyebrow={t('bornOn', { date: formatDate(baby.birth_date, lang) })}
        title={baby.name}
        subtitle={formatAge(baby.age_days, t)}
        leading={
          <button
            type="button"
            className="baby-detail-avatar-btn"
            id="profile-photo"
            aria-expanded={editingAvatar}
            aria-controls="baby-avatar-editor"
            aria-label={t('editProfilePhoto')}
            onClick={() => setEditingAvatar((open) => !open)}
          >
            <BabyAvatar name={baby.name} sex={baby.sex} avatarUrl={baby.avatar_url} size="lg" />
          </button>
        }
        actions={
          <ButtonLink to={`/babies/${id}/log`} variant="primary" icon="clock">
            {t('quickLog')}
          </ButtonLink>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {confirmDialog}

      {editingAvatar && (
        <div className="baby-detail-avatar-editor" id="baby-avatar-editor">
          <BabyAvatarField
            name={baby.name}
            sex={baby.sex}
            avatarUrl={baby.avatar_url}
            onUpload={uploadAvatar}
            onRemove={removeAvatar}
            busy={avatarBusy}
            showLabel={false}
          />
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditingAvatar(false)}>
            {t('close')}
          </Button>
        </div>
      )}

      <nav className="baby-detail-destinations" aria-label={t('babyDestinationsLabel')}>
        <ButtonLink to={`/babies/${id}/album`} variant="secondary" size="sm" icon="book">
          {t('destAlbum')}
        </ButtonLink>
        <ButtonLink to={`/babies/${id}/firsts`} variant="secondary" size="sm" icon="star">
          {t('destFirsts')}
        </ButtonLink>
        <ButtonLink to={`/babies/${id}/growth-story`} variant="secondary" size="sm" icon="sprout">
          {t('destGrowthStory')}
        </ButtonLink>
        <ButtonLink to={`/babies/${id}/wrapped`} variant="secondary" size="sm" icon="star">
          {t('destWrapped')}
        </ButtonLink>
        <ButtonLink to={`/babies/${id}/routine`} variant="secondary" size="sm" icon="calendar">
          {t('destRoutine')}
        </ButtonLink>
      </nav>

      <Section title={t('growth')} icon="sprout" id="growth">
        <StatGrid>
          <StatTile
            icon="scale"
            label={t('weight')}
            value={latest.weight ? `${latest.weight.weight_kg} ${t('unitKg')}` : '—'}
            meta={
              latest.weight?.weight_percentile != null
                ? t('percentileShort', { value: Math.round(latest.weight.weight_percentile) })
                : undefined
            }
          />
          <StatTile
            icon="sprout"
            label={t('height')}
            value={latest.height ? `${latest.height.height_cm} ${t('unitCm')}` : '—'}
            meta={
              latest.height?.height_percentile != null
                ? t('percentileShort', { value: Math.round(latest.height.height_percentile) })
                : undefined
            }
          />
        </StatGrid>

        {!measureFormOpen ? (
          <div className="form-actions">
            <Button
              type="button"
              variant="secondary"
              icon="plus"
              onClick={() => {
                setWeight('')
                setHeight('')
                setNotes('')
                setRecordedDate(toDateInputValue())
                setRecordedTime('')
                setEditingId(null)
                setMeasureFormOpen(true)
              }}
            >
              {t('addMeasurement')}
            </Button>
          </div>
        ) : (
          <form className="form inline-form" onSubmit={onMeasure}>
            <FieldRow>
              <TextField
                label={t('weightKg')}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
              <TextField
                label={t('heightCm')}
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </FieldRow>
            <FieldRow>
              <TextField
                label={t('measurementDate')}
                type="date"
                required
                value={recordedDate}
                onChange={(e) => setRecordedDate(e.target.value)}
              />
              <TextField
                label={t('measurementTime')}
                type="time"
                value={recordedTime}
                onChange={(e) => setRecordedTime(e.target.value)}
                hint={t('measurementTimeHint')}
              />
            </FieldRow>
            <TextField
              label={t('notes')}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="form-actions">
              <Button
                variant="primary"
                type="submit"
                icon="plus"
                busy={saving}
                disabled={!weight && !height}
              >
                {t('addMeasurement')}
              </Button>
              <Button type="button" variant="ghost" onClick={resetMeasureForm}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        )}

        {measurements.length > 0 && (
          <>
            <List label={t('measurementHistory')}>
              {visibleMeasurements.map((m) => {
                const isEditing = editingId === m.id
                return (
                <ListRow
                  key={m.id}
                  icon="scale"
                  title={[
                    m.weight_kg != null ? `${m.weight_kg} ${t('unitKg')}` : null,
                    m.height_cm != null ? `${m.height_cm} ${t('unitCm')}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={[formatDate(m.recorded_at, lang), m.notes].filter(Boolean).join(' · ')}
                  trailing={
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="edit"
                        iconOnly
                        aria-label={t('edit')}
                        title={t('edit')}
                        onClick={() => (isEditing ? resetMeasureForm() : startEdit(m))}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        iconOnly
                        aria-label={t('delete')}
                        title={t('delete')}
                        onClick={() => void removeMeasurement(m)}
                      />
                    </>
                  }
                  below={
                    isEditing ? (
                      <form
                        id={`measurement-${m.id}`}
                        className="form inline-form inline-edit-form"
                        onSubmit={onMeasure}
                      >
                        <FieldRow>
                          <TextField
                            label={t('weightKg')}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            value={weight}
                            onChange={(e) => setWeight(e.target.value)}
                          />
                          <TextField
                            label={t('heightCm')}
                            type="number"
                            inputMode="decimal"
                            step="0.1"
                            min="0"
                            value={height}
                            onChange={(e) => setHeight(e.target.value)}
                          />
                        </FieldRow>
                        <FieldRow>
                          <TextField
                            label={t('measurementDate')}
                            type="date"
                            required
                            value={recordedDate}
                            onChange={(e) => setRecordedDate(e.target.value)}
                          />
                          <TextField
                            label={t('measurementTime')}
                            type="time"
                            value={recordedTime}
                            onChange={(e) => setRecordedTime(e.target.value)}
                            hint={t('measurementTimeHint')}
                          />
                        </FieldRow>
                        <TextField
                          label={t('notes')}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                        <div className="form-actions">
                          <Button
                            variant="primary"
                            type="submit"
                            icon="check"
                            busy={saving}
                            disabled={!weight && !height}
                          >
                            {t('saveMeasurement')}
                          </Button>
                          <Button type="button" variant="ghost" onClick={resetMeasureForm}>
                            {t('cancel')}
                          </Button>
                        </div>
                      </form>
                    ) : undefined
                  }
                >
                  {(m.weight_percentile != null || m.height_percentile != null) && (
                    <span className="measure-badges">
                      {m.weight_percentile != null && (
                        <Badge variant="tag" tone="brand">
                          {t('weightShort')}{' '}
                          {t('percentileShort', { value: Math.round(m.weight_percentile) })}
                        </Badge>
                      )}
                      {m.height_percentile != null && (
                        <Badge variant="tag" tone="brand">
                          {t('heightShort')}{' '}
                          {t('percentileShort', { value: Math.round(m.height_percentile) })}
                        </Badge>
                      )}
                    </span>
                  )}
                </ListRow>
                )
              })}
            </List>
            {hasHiddenMeasurements && (
              <div className="form-actions">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllMeasurements((open) => !open)}
                >
                  {showAllMeasurements ? t('showFewerMeasurements') : t('showAllMeasurements')}
                </Button>
              </div>
            )}
          </>
        )}
      </Section>

      <Section
        title={t('moments')}
        icon="star"
        id="milestones"
        description={t(isMemory ? 'momentsMemoriesHint' : 'momentsHint')}
        action={
          addingMoment ? (
            <Button type="button" variant="ghost" size="sm" onClick={closeMomentComposer}>
              {t('doneAddingMoments')}
            </Button>
          ) : (
            <Button type="button" variant="secondary" size="sm" icon="plus" onClick={startAddMoment}>
              {t(isMemory ? 'addMemory' : 'addMilestone')}
            </Button>
          )
        }
      >
        <SegmentedControl
          label={t('momentsKindLabel')}
          value={momentKind}
          stretch
          onChange={(value) => {
            setMomentKind(value)
            resetMilestoneForm()
          }}
          options={[
            { value: 'developmental', label: t('momentsKindMilestones'), icon: 'star' },
            { value: 'memory', label: t('momentsKindMemories'), icon: 'heart' },
          ]}
        />

        {addingMoment && (
          <div className="moment-composer">
            {isMemory && !addingCustomMemory && (
              <div className="form-actions">
                <Button type="button" variant="secondary" icon="plus" onClick={startAddCustomMemory}>
                  {t('addCustomMemory')}
                </Button>
              </div>
            )}

            {addingCustomMemory && (
              <form className="form inline-form" onSubmit={onSaveMilestone}>
                <TextField
                  label={t('milestoneTitle')}
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  required
                />
                <TextField
                  label={t('milestoneDate')}
                  type="date"
                  value={msDate}
                  onChange={(e) => setMsDate(e.target.value)}
                />
                <TextField
                  label={t('notes')}
                  value={msNotes}
                  onChange={(e) => setMsNotes(e.target.value)}
                />
                <div className="form-actions">
                  <Button
                    variant="primary"
                    type="submit"
                    icon="check"
                    busy={msSaving}
                    disabled={!msTitle.trim()}
                  >
                    {t('saveMemory')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setAddingCustomMemory(false)
                      setMsTitle('')
                      setMsNotes('')
                    }}
                  >
                    {t('cancel')}
                  </Button>
                </div>
              </form>
            )}

            {!addingCustomMemory &&
              (upcoming.length === 0 ? (
                <EmptyState
                  icon="star"
                  title={t(isMemory ? 'memoriesCatalogEmpty' : 'milestonesCatalogEmpty')}
                  body={t(isMemory ? 'memoriesCatalogEmptyHint' : 'milestonesCatalogEmptyHint')}
                />
              ) : (
                <div className="catalog">
                  {catalogByBand.map(({ band, items }) => (
                    <div key={band.key} className="catalog-band">
                      <h3 className="subheading">{t(band.labelKey)}</h3>
                      <div className="catalog-grid">
                        {items.map((c) => (
                          <button
                            key={c.key}
                            type="button"
                            className="catalog-item"
                            onClick={() => void addCatalog(c)}
                          >
                            <Icon name="plus" size={16} />
                            <span className="catalog-title">
                              {lang === 'he' ? c.title_he : c.title_en}
                            </span>
                            <span className="catalog-meta">
                              {categoryLabel(c.category, t)} ·{' '}
                              {typicalRangeLabel(c.typical_days_from, c.typical_days_to, t)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
          </div>
        )}

        {!addingMoment &&
          (timelineMilestones.length === 0 ? (
            <EmptyState
              icon="clock"
              title={t(isMemory ? 'memoriesTimelineEmpty' : 'milestonesTimelineEmpty')}
              body={t(isMemory ? 'memoriesTimelineEmptyHint' : 'milestonesTimelineEmptyHint')}
            />
          ) : (
            <ol className="milestone-timeline">
              {timelineMilestones.map((m) => {
                const ageLabel = m.achieved_at
                  ? t('milestoneAgeAt', {
                      age: formatAge(ageDaysAt(baby.birth_date, m.achieved_at), t),
                    })
                  : null
                const note = notesSnippet(m.notes)
                const editLabel = m.kind === 'memory' ? t('editMemory') : t('editMilestone')
                const isEditing = editingMilestoneId === m.id
                const saveLabel = m.kind === 'memory' ? t('saveMemory') : t('saveMilestone')
                return (
                  <li
                    key={m.id}
                    id={`milestone-${m.id}`}
                    className={
                      m.id === focusMilestoneId
                        ? 'milestone-timeline-item is-focused'
                        : 'milestone-timeline-item'
                    }
                  >
                    <span className="milestone-timeline-marker" aria-hidden />
                    <div className="milestone-timeline-card">
                      <div className="milestone-timeline-heading">
                        <div className="milestone-timeline-heading-text">
                          <span className="milestone-timeline-title">{m.title}</span>
                          <span className="milestone-timeline-date">
                            {m.achieved_at ? formatDate(m.achieved_at, lang) : '—'}
                          </span>
                        </div>
                        <div className="milestone-timeline-actions">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="edit"
                            iconOnly
                            aria-label={editLabel}
                            title={editLabel}
                            onClick={() =>
                              isEditing ? resetMilestoneForm() : startEditMilestone(m)
                            }
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            iconOnly
                            aria-label={t('delete')}
                            title={t('delete')}
                            onClick={() => void removeMilestone(m)}
                          />
                        </div>
                      </div>
                      {isEditing ? (
                        <form
                          className="form inline-form inline-edit-form"
                          onSubmit={onSaveMilestone}
                        >
                          <TextField
                            label={t('milestoneTitle')}
                            value={msTitle}
                            onChange={(e) => setMsTitle(e.target.value)}
                            required
                          />
                          <TextField
                            label={t('milestoneDate')}
                            type="date"
                            value={msDate}
                            onChange={(e) => setMsDate(e.target.value)}
                          />
                          <TextField
                            label={t('notes')}
                            value={msNotes}
                            onChange={(e) => setMsNotes(e.target.value)}
                          />
                          <div className="form-actions">
                            <Button
                              variant="primary"
                              type="submit"
                              icon="check"
                              busy={msSaving}
                              disabled={!msTitle.trim()}
                            >
                              {saveLabel}
                            </Button>
                            <Button type="button" variant="ghost" onClick={resetMilestoneForm}>
                              {t('cancel')}
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          {ageLabel && <p className="milestone-timeline-meta">{ageLabel}</p>}
                          {note && <p className="milestone-timeline-notes">{note}</p>}
                        </>
                      )}
                      <MilestoneMediaGallery
                        babyId={id}
                        milestone={m}
                        onChanged={load}
                        editMode={isEditing}
                      />
                    </div>
                  </li>
                )
              })}
            </ol>
          ))}
      </Section>

      <Section
        title={t('tips')}
        icon="bulb"
        id="tips"
        description={t('tipsHint')}
        action={
          <ButtonLink to={`/babies/${id}/routine`} variant="secondary" size="sm" icon="calendar">
            {t('openRoutine')}
          </ButtonLink>
        }
      >
        {featuredTip ? (
          <TipCard tip={featuredTip} label={t('todayTip')} />
        ) : (
          <EmptyState icon="bulb" title={t('tipsEmptyTitle')} body={t('tipsEmptyBody')} />
        )}
      </Section>
    </>
  )
}

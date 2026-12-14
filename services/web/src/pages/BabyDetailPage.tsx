import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  api,
  type Baby,
  type CatalogMilestone,
  type Measurement,
  type Milestone,
  type MilestoneMedia,
  type Tip,
} from '../api'
import { useBabies, useRouteBaby } from '../babies'
import { BabyAvatar } from '../components/BabyAvatar'
import { BabyAvatarField } from '../components/BabyAvatarField'
import { Button, ButtonLink } from '../components/Button'
import { FieldRow, TextField } from '../components/Field'
import { EmptyState, errorMessage, LoadingState, Notice } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { StatGrid, StatTile } from '../components/StatTile'
import { TipCard } from '../components/TipCard'
import { useToast } from '../components/Toast'
import { formatAge, formatDate } from '../lib/format'

function weeksRange(fromDays: number, toDays: number): { from: number; to: number } {
  return { from: Math.round(fromDays / 7), to: Math.round(toDays / 7) }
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
}: {
  babyId: number
  milestone: Milestone
  onChanged: () => Promise<void>
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<MilestoneMedia | null>(null)

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    try {
      for (const file of files) {
        await api.uploadMilestoneMedia(babyId, milestone.id, file)
      }
      await onChanged()
      toast({ message: t('milestoneMediaAdded') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function onRemove(media: MilestoneMedia) {
    if (!window.confirm(t('confirmDeleteMilestoneMedia'))) return
    setBusy(true)
    try {
      await api.deleteMilestoneMedia(babyId, milestone.id, media.id)
      if (preview?.id === media.id) setPreview(null)
      await onChanged()
      toast({ message: t('milestoneMediaRemoved') })
    } catch (err) {
      toast({ message: errorMessage(err, t('genericError')), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const media = milestone.media ?? []

  return (
    <div className="milestone-media">
      {media.length > 0 && (
        <div className="milestone-media-grid" role="list">
          {media.map((item) => {
            const kind = mediaKind(item.content_type)
            return (
              <div key={item.id} className="milestone-media-item" role="listitem">
                {kind === 'image' ? (
                  <button
                    type="button"
                    className="milestone-media-thumb"
                    onClick={() => setPreview(item)}
                    aria-label={item.original_filename || t('milestoneMediaView')}
                  >
                    <img src={item.content_url} alt="" loading="lazy" />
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
                <button
                  type="button"
                  className="milestone-media-remove"
                  onClick={() => void onRemove(item)}
                  disabled={busy}
                  aria-label={t('removeMilestoneMedia')}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}
      <div className="milestone-media-actions">
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*,audio/*"
          multiple
          hidden
          onChange={(e) => void onPick(e)}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon="upload"
          busy={busy}
          onClick={() => inputRef.current?.click()}
        >
          {t('attachMilestoneMedia')}
        </Button>
      </div>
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
    </div>
  )
}

export function BabyDetailPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { refresh } = useBabies()
  useRouteBaby(id)
  const [baby, setBaby] = useState<Baby | null>(null)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [catalog, setCatalog] = useState<CatalogMilestone[]>([])
  const [tips, setTips] = useState<Tip[]>([])
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')
  const [saving, setSaving] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [error, setError] = useState('')
  const lang = i18n.language

  const load = useCallback(async () => {
    try {
      const [b, m, ms, cat, tipList] = await Promise.all([
        api.getBaby(id),
        api.listMeasurements(id),
        api.listMilestones(id),
        api.milestoneCatalog(),
        api.listTips(id, lang),
      ])
      setBaby(b)
      setMeasurements(m)
      setMilestones(ms)
      setCatalog(cat)
      setTips(tipList)
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, lang, t])

  useEffect(() => {
    void load()
  }, [load])

  async function onMeasure(e: FormEvent) {
    e.preventDefault()
    if (!weight && !height) return
    setSaving(true)
    try {
      await api.createMeasurement(id, {
        weight_kg: weight ? Number(weight) : undefined,
        height_cm: height ? Number(height) : undefined,
      })
      setWeight('')
      setHeight('')
      await load()
      toast({ message: t('measurementSaved') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setSaving(false)
    }
  }

  async function addCatalog(item: CatalogMilestone) {
    const title = lang === 'he' ? item.title_he : item.title_en
    try {
      await api.createMilestone(id, {
        title,
        catalog_key: item.key,
        achieved_at: new Date().toISOString().slice(0, 10),
      })
      await load()
      toast({ message: t('milestoneAdded', { title }) })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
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

  if (!baby) return error ? <Notice tone="error">{error}</Notice> : <LoadingState />

  const latest = measurements.reduce<{ weight?: Measurement; height?: Measurement }>((acc, m) => {
    if (m.weight_kg != null && !acc.weight) acc.weight = m
    if (m.height_cm != null && !acc.height) acc.height = m
    return acc
  }, {})
  const achievedKeys = new Set(milestones.map((m) => m.catalog_key).filter(Boolean))
  const upcoming = catalog.filter((c) => !achievedKeys.has(c.key))
  const relevantTips = tips.filter((tip) => tip.days_from <= baby.age_days && tip.days_to >= baby.age_days)
  const shownTips = relevantTips.length ? relevantTips : tips.slice(0, 3)

  return (
    <>
      <PageHeader
        eyebrow={t('bornOn', { date: formatDate(baby.birth_date, lang) })}
        title={baby.name}
        subtitle={formatAge(baby.age_days, t)}
        leading={<BabyAvatar name={baby.name} avatarUrl={baby.avatar_url} size="lg" />}
        actions={
          <ButtonLink to={`/babies/${id}/log`} variant="primary" icon="clock">
            {t('quickLog')}
          </ButtonLink>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <Section title={t('profilePhoto')} icon="baby" id="profile-photo">
        <BabyAvatarField
          name={baby.name}
          avatarUrl={baby.avatar_url}
          onUpload={uploadAvatar}
          onRemove={removeAvatar}
          busy={avatarBusy}
          showLabel={false}
        />
      </Section>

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
          <Button variant="primary" type="submit" icon="plus" busy={saving} disabled={!weight && !height}>
            {t('addMeasurement')}
          </Button>
        </form>

        {measurements.length > 0 && (
          <List label={t('measurementHistory')}>
            {measurements.map((m) => (
              <ListRow
                key={m.id}
                icon="scale"
                title={[
                  m.weight_kg != null ? `${m.weight_kg} ${t('unitKg')}` : null,
                  m.height_cm != null ? `${m.height_cm} ${t('unitCm')}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                meta={formatDate(m.recorded_at, lang)}
                trailing={
                  <span className="chip-row">
                    {m.weight_percentile != null && (
                      <span className="chip">
                        {t('weightShort')} {t('percentileShort', { value: Math.round(m.weight_percentile) })}
                      </span>
                    )}
                    {m.height_percentile != null && (
                      <span className="chip">
                        {t('heightShort')} {t('percentileShort', { value: Math.round(m.height_percentile) })}
                      </span>
                    )}
                  </span>
                }
              />
            ))}
          </List>
        )}
      </Section>

      <Section title={t('milestones')} icon="star" id="milestones" description={t('milestonesMediaHint')}>
        {milestones.length === 0 ? (
          <EmptyState icon="star" title={t('milestonesEmpty')} body={t('milestonesEmptyHint')} />
        ) : (
          <List>
            {milestones.map((m) => (
              <ListRow
                key={m.id}
                icon="star"
                tone="milestone"
                title={m.title}
                meta={m.achieved_at ? formatDate(m.achieved_at, lang) : '—'}
              >
                <MilestoneMediaGallery babyId={id} milestone={m} onChanged={load} />
              </ListRow>
            ))}
          </List>
        )}
        {upcoming.length > 0 && (
          <div className="catalog">
            <h3 className="subheading">{t('addFromCatalog')}</h3>
            <div className="catalog-grid">
              {upcoming.map((c) => {
                const range = weeksRange(c.typical_days_from, c.typical_days_to)
                return (
                  <button
                    key={c.key}
                    type="button"
                    className="catalog-item"
                    onClick={() => void addCatalog(c)}
                  >
                    <Icon name="plus" size={16} />
                    <span className="catalog-title">{lang === 'he' ? c.title_he : c.title_en}</span>
                    <span className="catalog-meta">{t('typicalWeeks', range)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </Section>

      {shownTips.length > 0 && (
        <Section title={t('tips')} icon="bulb" id="tips" description={t('tipsHint')}>
          <div className="tip-list">
            {shownTips.map((tip) => (
              <TipCard key={tip.id} tip={tip} />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

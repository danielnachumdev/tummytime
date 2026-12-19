import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { CatalogMilestone, Milestone, MilestoneKind } from '../../api'
import { Button } from '../../components/Button'
import { TextField } from '../../components/Field'
import { EmptyState } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { Section } from '../../components/Section'
import { SegmentedControl } from '../../components/SegmentedControl'
import {
  categoryLabel,
  typicalRangeLabel,
  type AgeBand,
} from './catalogLabels'
import { MomentTimelineItem } from './MomentTimelineItem'

type MomentKind = MilestoneKind

type Props = {
  babyId: number
  birthDate: string
  lang: string
  momentKind: MomentKind
  isMemory: boolean
  addingMoment: boolean
  addingCustomMemory: boolean
  upcoming: CatalogMilestone[]
  catalogByBand: { band: AgeBand; items: CatalogMilestone[] }[]
  timelineMilestones: Milestone[]
  focusMilestoneId: number | null
  editingMilestoneId: number | null
  msTitle: string
  msDate: string
  msNotes: string
  msSaving: boolean
  onChanged: () => Promise<void>
  onMomentKind: (kind: MomentKind) => void
  onStartAddMoment: () => void
  onCloseComposer: () => void
  onStartAddCustomMemory: () => void
  onCancelCustomMemory: () => void
  onAddCatalog: (item: CatalogMilestone) => void
  onStartEdit: (m: Milestone) => void
  onResetForm: () => void
  onSave: (e: FormEvent) => void
  onRemove: (m: Milestone) => void
  onTitle: (value: string) => void
  onDate: (value: string) => void
  onNotes: (value: string) => void
}

export function MomentsSection({
  babyId,
  birthDate,
  lang,
  momentKind,
  isMemory,
  addingMoment,
  addingCustomMemory,
  upcoming,
  catalogByBand,
  timelineMilestones,
  focusMilestoneId,
  editingMilestoneId,
  msTitle,
  msDate,
  msNotes,
  msSaving,
  onChanged,
  onMomentKind,
  onStartAddMoment,
  onCloseComposer,
  onStartAddCustomMemory,
  onCancelCustomMemory,
  onAddCatalog,
  onStartEdit,
  onResetForm,
  onSave,
  onRemove,
  onTitle,
  onDate,
  onNotes,
}: Props) {
  const { t } = useTranslation()

  return (
    <Section
      title={t('moments')}
      icon="star"
      id="milestones"
      description={t(isMemory ? 'momentsMemoriesHint' : 'momentsHint')}
      action={
        addingMoment ? (
          <Button type="button" variant="ghost" size="sm" onClick={onCloseComposer}>
            {t('doneAddingMoments')}
          </Button>
        ) : (
          <Button type="button" variant="secondary" size="sm" icon="plus" onClick={onStartAddMoment}>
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
          onMomentKind(value)
          onResetForm()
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
              <Button type="button" variant="secondary" icon="plus" onClick={onStartAddCustomMemory}>
                {t('addCustomMemory')}
              </Button>
            </div>
          )}

          {addingCustomMemory && (
            <form className="form inline-form" onSubmit={onSave}>
              <TextField
                label={t('milestoneTitle')}
                value={msTitle}
                onChange={(e) => onTitle(e.target.value)}
                required
              />
              <TextField
                label={t('milestoneDate')}
                type="date"
                value={msDate}
                onChange={(e) => onDate(e.target.value)}
              />
              <TextField
                label={t('notes')}
                value={msNotes}
                onChange={(e) => onNotes(e.target.value)}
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
                <Button type="button" variant="ghost" onClick={onCancelCustomMemory}>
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
                          onClick={() => onAddCatalog(c)}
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
            {timelineMilestones.map((m) => (
              <MomentTimelineItem
                key={m.id}
                babyId={babyId}
                birthDate={birthDate}
                lang={lang}
                milestone={m}
                focused={m.id === focusMilestoneId}
                isEditing={editingMilestoneId === m.id}
                msTitle={msTitle}
                msDate={msDate}
                msNotes={msNotes}
                msSaving={msSaving}
                onChanged={onChanged}
                onStartEdit={onStartEdit}
                onResetForm={onResetForm}
                onSave={onSave}
                onRemove={onRemove}
                onTitle={onTitle}
                onDate={onDate}
                onNotes={onNotes}
              />
            ))}
          </ol>
        ))}
    </Section>
  )
}

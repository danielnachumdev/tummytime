import { useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Measurement } from '../../api'
import { useRouteBaby } from '../../babies'
import { ButtonLink } from '../../components/Button'
import { EmptyState, LoadingState, Notice } from '../../components/Feedback'
import { Section } from '../../components/Section'
import { TipCard } from '../../components/TipCard'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { BabyDetailHeader } from './BabyDetailHeader'
import { ExercisesSection } from './ExercisesSection'
import { GrowthSection } from './GrowthSection'
import { MomentsSection } from './MomentsSection'
import { useBabyDetailData } from '../../hooks/useBabyDetailData'
import { useBabyDetailHash } from '../../hooks/useBabyDetailHash'
import { useMeasurementForm } from '../../hooks/useMeasurementForm'
import { useMomentComposer } from '../../hooks/useMomentComposer'
import './BabyDetailPage.css'

export function BabyDetailPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { hash } = useLocation()
  useRouteBaby(id)

  const data = useBabyDetailData(id)
  const measure = useMeasurementForm(id, data.load, confirm, data.setError)
  const moments = useMomentComposer(
    id,
    data.lang,
    data.load,
    confirm,
    data.setError,
    data.milestones,
    data.catalog,
    data.memoryCatalog,
  )
  const focusMilestoneId = useBabyDetailHash(
    hash,
    data.baby,
    data.milestones,
    moments.timelineMilestones,
    data.editingAvatar,
    moments.setMomentKind,
    moments.setAddingMoment,
    data.setEditingAvatar,
  )

  if (!data.baby) return data.error ? <Notice tone="error">{data.error}</Notice> : <LoadingState />

  const latest = data.measurements.reduce<{
    weight?: Measurement
    height?: Measurement
    head?: Measurement
  }>((acc, m) => {
    if (m.weight_kg != null && !acc.weight) acc.weight = m
    if (m.height_cm != null && !acc.height) acc.height = m
    if (m.head_cm != null && !acc.head) acc.head = m
    return acc
  }, {})
  const relevantTips = data.tips.filter(
    (tip) => tip.days_from <= data.baby!.age_days && tip.days_to >= data.baby!.age_days,
  )
  const featuredTip = relevantTips[0] ?? data.tips[0] ?? null

  return (
    <>
      <BabyDetailHeader
        id={id}
        baby={data.baby}
        lang={data.lang}
        editingAvatar={data.editingAvatar}
        editingNames={data.editingNames}
        avatarBusy={data.avatarBusy}
        onToggleAvatar={() => data.setEditingAvatar((open) => !open)}
        onCloseAvatar={() => data.setEditingAvatar(false)}
        onToggleNames={() => data.setEditingNames((open) => !open)}
        onCloseNames={() => data.setEditingNames(false)}
        onSaveNames={data.saveBabyNames}
        onUpload={data.uploadAvatar}
        onRemove={data.removeAvatar}
      />
      {data.error && <Notice tone="error">{data.error}</Notice>}
      {confirmDialog}

      <GrowthSection
        lang={data.lang}
        measurements={data.measurements}
        latest={latest}
        measureFormOpen={measure.measureFormOpen}
        showAllMeasurements={measure.showAllMeasurements}
        editingId={measure.editingId}
        weight={measure.weight}
        height={measure.height}
        head={measure.head}
        notes={measure.notes}
        recordedDate={measure.recordedDate}
        recordedTime={measure.recordedTime}
        saving={measure.saving}
        onOpenAdd={measure.openAdd}
        onMeasure={(e) => void measure.onMeasure(e)}
        onResetMeasureForm={measure.resetMeasureForm}
        onStartEdit={measure.startEdit}
        onRemove={(m) => void measure.removeMeasurement(m)}
        onToggleShowAll={() => measure.setShowAllMeasurements((open) => !open)}
        onWeight={measure.setWeight}
        onHeight={measure.setHeight}
        onHead={measure.setHead}
        onNotes={measure.setNotes}
        onRecordedDate={measure.setRecordedDate}
        onRecordedTime={measure.setRecordedTime}
      />

      <ExercisesSection babyId={id} ageDays={data.baby.age_days} />

      <MomentsSection
        babyId={id}
        birthDate={data.baby.birth_date}
        lang={data.lang}
        momentKind={moments.momentKind}
        isMemory={moments.isMemory}
        addingMoment={moments.addingMoment}
        addingCustomMemory={moments.addingCustomMemory}
        upcoming={moments.upcoming}
        catalogByBand={moments.catalogByBand}
        timelineMilestones={moments.timelineMilestones}
        focusMilestoneId={focusMilestoneId}
        editingMilestoneId={moments.editingMilestoneId}
        msTitle={moments.msTitle}
        msDate={moments.msDate}
        msNotes={moments.msNotes}
        msSaving={moments.msSaving}
        onChanged={data.load}
        onMomentKind={moments.setMomentKind}
        onStartAddMoment={moments.startAddMoment}
        onCloseComposer={moments.closeMomentComposer}
        onStartAddCustomMemory={moments.startAddCustomMemory}
        onCancelCustomMemory={moments.cancelCustomMemory}
        onAddCatalog={(c) => void moments.addCatalog(c)}
        onStartEdit={moments.startEditMilestone}
        onResetForm={moments.resetMilestoneForm}
        onSave={(e) => void moments.onSaveMilestone(e)}
        onRemove={(m) => void moments.removeMilestone(m)}
        onTitle={moments.setMsTitle}
        onDate={moments.setMsDate}
        onNotes={moments.setMsNotes}
      />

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

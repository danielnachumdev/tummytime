import { Navigate, useLocation, useParams } from 'react-router-dom'
import type { Measurement } from '../../api'
import { useRouteBaby } from '../../babies'
import { LoadingState, Notice } from '../../components/Feedback'
import { useConfirmDialog } from '../../hooks/useConfirmDialog'
import { BabyDetailHeader } from './BabyDetailHeader'
import { GrowthSection } from './GrowthSection'
import { useBabyDetailData } from '../../hooks/useBabyDetailData'
import { useBabyDetailHash } from '../../hooks/useBabyDetailHash'
import { useMeasurementForm } from '../../hooks/useMeasurementForm'
import './BabyDetailPage.css'

function memoriesHash(hash: string): boolean {
  return hash === '#milestones' || hash === '#memories' || /^#milestone-\d+$/.test(hash)
}

export function BabyDetailPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { hash } = useLocation()
  useRouteBaby(id)

  const data = useBabyDetailData(id)
  const measure = useMeasurementForm(id, data.load, confirm, data.setError)
  useBabyDetailHash(
    hash,
    data.baby,
    data.milestones,
    data.milestones,
    data.editingAvatar,
    undefined,
    undefined,
    data.setEditingAvatar,
  )

  if (hash === '#exercises') return <Navigate to="/activities" replace />
  if (memoriesHash(hash)) return <Navigate to={`/babies/${id}/memories${hash}`} replace />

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

  return (
    <>
      <BabyDetailHeader
        id={id}
        baby={data.baby}
        lang={data.lang}
        editingAvatar={data.editingAvatar}
        editingNames={data.editingNames}
        avatarBusy={data.avatarBusy}
        avatarProgress={data.avatarProgress}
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
    </>
  )
}

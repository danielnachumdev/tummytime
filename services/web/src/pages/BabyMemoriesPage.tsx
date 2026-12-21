import { Navigate, useLocation, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useRouteBaby } from '../babies'
import { LoadingState, Notice } from '../components/Feedback'
import { List, ListRow } from '../components/List'
import { PageHeader } from '../components/PageHeader'
import { Section } from '../components/Section'
import { useBabyDetailData } from '../hooks/useBabyDetailData'
import { useBabyDetailHash } from '../hooks/useBabyDetailHash'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { useMomentComposer } from '../hooks/useMomentComposer'
import { displayBabyName } from '../lib/babyName'
import { formatAge } from '../lib/format'
import { MomentsSection } from './baby-detail/MomentsSection'
import './baby-detail/BabyDetailPage.css'

export function BabyMemoriesPage() {
  const { babyId = '' } = useParams()
  const id = Number(babyId)
  const { t } = useTranslation()
  const { confirm, dialog: confirmDialog } = useConfirmDialog()
  const { hash } = useLocation()
  useRouteBaby(id)

  const data = useBabyDetailData(id)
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

  if (!Number.isFinite(id) || id <= 0) return <Navigate to="/" replace />
  if (!data.baby) return data.error ? <Notice tone="error">{data.error}</Notice> : <LoadingState />

  const name = displayBabyName(data.baby, data.lang)

  return (
    <>
      <PageHeader
        eyebrow={t('navMemories')}
        title={name}
        subtitle={formatAge(data.baby.age_days, t)}
        backTo={`/babies/${id}`}
      />
      {data.error && <Notice tone="error">{data.error}</Notice>}
      {confirmDialog}

      <Section title={t('navMemories')} icon="book" description={t('memoriesHubHint')}>
        <List>
          <ListRow title={t('destAlbum')} icon="book" to={`/babies/${id}/album`} />
          <ListRow title={t('destFirsts')} icon="star" to={`/babies/${id}/firsts`} />
          <ListRow title={t('destWrapped')} icon="star" to={`/babies/${id}/wrapped`} />
        </List>
      </Section>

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
    </>
  )
}

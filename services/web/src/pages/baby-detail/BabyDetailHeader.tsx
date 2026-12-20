import { useTranslation } from 'react-i18next'
import type { Baby } from '../../api'
import { BabyAvatar } from '../../components/BabyAvatar'
import { BabyAvatarField } from '../../components/BabyAvatarField'
import { Button, ButtonLink } from '../../components/Button'
import { PageHeader } from '../../components/PageHeader'
import { formatAge, formatDate } from '../../lib/format'

type Props = {
  id: number
  baby: Baby
  lang: string
  editingAvatar: boolean
  avatarBusy: boolean
  onToggleAvatar: () => void
  onCloseAvatar: () => void
  onUpload: (file: File) => Promise<void>
  onRemove: () => Promise<void>
}

export function BabyDetailHeader({
  id,
  baby,
  lang,
  editingAvatar,
  avatarBusy,
  onToggleAvatar,
  onCloseAvatar,
  onUpload,
  onRemove,
}: Props) {
  const { t } = useTranslation()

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
            onClick={onToggleAvatar}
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

      {editingAvatar && (
        <div className="baby-detail-avatar-editor" id="baby-avatar-editor">
          <BabyAvatarField
            name={baby.name}
            sex={baby.sex}
            avatarUrl={baby.avatar_url}
            onUpload={onUpload}
            onRemove={onRemove}
            busy={avatarBusy}
            showLabel={false}
          />
          <Button type="button" variant="ghost" size="sm" onClick={onCloseAvatar}>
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
        <ButtonLink to={`/babies/${id}/exercises`} variant="secondary" size="sm" icon="baby">
          {t('destExercises')}
        </ButtonLink>
      </nav>
    </>
  )
}

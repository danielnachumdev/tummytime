import { useTranslation } from 'react-i18next'
import type { Baby, TransferProgress } from '../../api'
import { BabyAvatar } from '../../components/BabyAvatar'
import { BabyAvatarField } from '../../components/BabyAvatarField'
import { Button, ButtonLink } from '../../components/Button'
import { EditBabyNamesForm } from '../../components/EditBabyNamesForm'
import { PageHeader } from '../../components/PageHeader'
import { displayBabyName, hebrewBabyNameClass } from '../../lib/babyName'
import { formatAge, formatDate } from '../../lib/format'
import { genderContext } from '../../lib/genderContext'

type Props = {
  id: number
  baby: Baby
  lang: string
  editingAvatar: boolean
  editingNames: boolean
  avatarBusy: boolean
  avatarProgress: TransferProgress | null
  onToggleAvatar: () => void
  onCloseAvatar: () => void
  onToggleNames: () => void
  onCloseNames: () => void
  onSaveNames: (baby: Baby) => Promise<void>
  onUpload: (file: File) => Promise<void>
  onRemove: () => Promise<void>
}

export function BabyDetailHeader({
  id,
  baby,
  lang,
  editingAvatar,
  editingNames,
  avatarBusy,
  avatarProgress,
  onToggleAvatar,
  onCloseAvatar,
  onToggleNames,
  onCloseNames,
  onSaveNames,
  onUpload,
  onRemove,
}: Props) {
  const { t } = useTranslation()
  const shownName = displayBabyName(baby, lang)

  return (
    <>
      <PageHeader
        eyebrow={t('bornOn', {
          date: formatDate(baby.birth_date, lang),
          context: genderContext(baby.sex),
        })}
        title={shownName}
        titleClassName={hebrewBabyNameClass(shownName)}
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
            <BabyAvatar name={shownName} sex={baby.sex} avatarUrl={baby.avatar_url} size="lg" />
          </button>
        }
        actions={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={onToggleNames}>
              {t('editBabyNames')}
            </Button>
            <ButtonLink to={`/babies/${id}/log`} variant="primary" icon="clock">
              {t('quickLog')}
            </ButtonLink>
          </>
        }
      />

      {editingAvatar && (
        <div className="baby-detail-avatar-editor" id="baby-avatar-editor">
          <BabyAvatarField
            name={shownName}
            sex={baby.sex}
            avatarUrl={baby.avatar_url}
            onUpload={onUpload}
            onRemove={onRemove}
            busy={avatarBusy}
            progress={avatarProgress}
            showLabel={false}
          />
          <Button type="button" variant="ghost" size="sm" onClick={onCloseAvatar}>
            {t('close')}
          </Button>
        </div>
      )}

      {editingNames && (
        <EditBabyNamesForm baby={baby} onSaved={onSaveNames} onCancel={onCloseNames} />
      )}

      <nav className="baby-detail-destinations" aria-label={t('babyDestinationsLabel')}>
        <ButtonLink to={`/babies/${id}/memories`} variant="secondary" size="sm" icon="book">
          {t('navMemories')}
        </ButtonLink>
        <ButtonLink to={`/babies/${id}/growth-story`} variant="secondary" size="sm" icon="sprout">
          {t('destGrowthStory')}
        </ButtonLink>
      </nav>
    </>
  )
}

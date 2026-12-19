import { useTranslation } from 'react-i18next'
import type { MilestoneMedia } from '../../api'
import { Button } from '../../components/Button'

type Props = {
  preview: MilestoneMedia
  onClose: () => void
}

export function MilestoneMediaLightbox({ preview, onClose }: Props) {
  const { t } = useTranslation()

  return (
    <div
      className="milestone-media-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={t('milestoneMediaView')}
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
      }}
    >
      <img src={preview.content_url} alt={preview.original_filename || ''} />
      <Button type="button" variant="secondary" icon="x" onClick={onClose}>
        {t('close')}
      </Button>
    </div>
  )
}

import { Link } from 'react-router-dom'
import type {
  AlbumCoverPage,
  AlbumMediaSlot,
  AlbumMilestonePage,
  AlbumPage,
  AlbumSlot,
} from '../lib/albumLayout'
import { albumTemplate } from '../lib/albumLayout'
import { formatAge, formatDate } from '../lib/format'
import { hebrewBabyNameClass } from '../lib/babyName'
import { useAlbumLocale } from './AlbumLocaleContext'
import { BabyAvatar } from './BabyAvatar'
import { Icon } from './Icon'
import './AlbumSheet.css'

type Props = {
  page: AlbumPage | null
  babyId: number
  onOpenMedia: (slot: AlbumMediaSlot, page: AlbumMilestonePage) => void
  /** Hide edit links (e.g. public share viewers). */
  readOnly?: boolean
}

/** One printed-page-shaped leaf of the album; `page: null` renders a blank facing page. */
export function AlbumSheet({ page, babyId, onOpenMedia, readOnly = false }: Props) {
  return (
    <div className="album-leaf">
      {page == null ? (
        <div className="album-sheet album-sheet-blank" aria-hidden />
      ) : page.type === 'cover' ? (
        <CoverSheet page={page} />
      ) : (
        <MilestoneSheet
          page={page}
          babyId={babyId}
          onOpenMedia={onOpenMedia}
          readOnly={readOnly}
        />
      )}
    </div>
  )
}

function CoverSheet({ page }: { page: AlbumCoverPage }) {
  const { t, lang } = useAlbumLocale()
  const range =
    page.firstDate && page.lastDate
      ? page.firstDate === page.lastDate
        ? formatDate(page.firstDate, lang)
        : t('albumCoverRange', {
            from: formatDate(page.firstDate, lang),
            to: formatDate(page.lastDate, lang),
          })
      : null
  return (
    <section className="album-sheet album-sheet-cover" aria-label={page.babyName}>
      <div className="album-cover">
        <p className="album-cover-eyebrow">{t('albumCoverEyebrow')}</p>
        <div className="album-cover-portrait">
          <BabyAvatar name={page.babyName} sex={page.sex} avatarUrl={page.avatarUrl} size="lg" />
        </div>
        <h2
          className={['album-cover-name', hebrewBabyNameClass(page.babyName)].filter(Boolean).join(' ')}
          dir="auto"
          lang={hebrewBabyNameClass(page.babyName) ? 'he' : undefined}
        >
          {page.babyName}
        </h2>
        <p className="album-cover-range">{range ?? t('albumCoverEmpty')}</p>
        {page.milestoneCount > 0 && (
          <p className="album-cover-count">{t('albumCoverCount', { count: page.milestoneCount })}</p>
        )}
      </div>
    </section>
  )
}

function MilestoneSheet({
  page,
  babyId,
  onOpenMedia,
  readOnly,
}: {
  page: AlbumMilestonePage
  babyId: number
  onOpenMedia: Props['onOpenMedia']
  readOnly: boolean
}) {
  const { t, lang } = useAlbumLocale()
  const lastIndex = page.slots.length - 1
  const layoutClass = albumTemplate(page.layout)?.cssClass ?? page.layout
  return (
    <section className="album-sheet album-sheet-milestone" aria-label={page.title}>
      <header className="album-sheet-header">
        <h2 className="album-sheet-title" dir="auto">{page.title}</h2>
        <p className="album-sheet-meta">
          <span>{formatDate(page.achievedAt, lang)}</span>
          <span aria-hidden> · </span>
          <span>{t('milestoneAgeAt', { age: formatAge(page.ageDays, t) })}</span>
        </p>
      </header>
      <div
        className={`album-slots album-slots-${layoutClass}`}
        data-count={page.slots.length}
        data-layout={page.layout}
      >
        {page.slots.map((slot, index) => (
          <SlotView
            key={slot.kind === 'empty' ? 'empty' : slot.mediaId}
            slot={slot}
            babyId={babyId}
            title={page.title}
            overflow={index === lastIndex ? page.overflow : 0}
            onOpen={(s) => onOpenMedia(s, page)}
            readOnly={readOnly}
          />
        ))}
      </div>
      {page.notes && <p className="album-sheet-notes" dir="auto">{page.notes}</p>}
      <footer className="album-sheet-folio">{page.number}</footer>
    </section>
  )
}

function SlotView({
  slot,
  babyId,
  title,
  overflow,
  onOpen,
  readOnly,
}: {
  slot: AlbumSlot
  babyId: number
  title: string
  overflow: number
  onOpen: (slot: AlbumMediaSlot) => void
  readOnly: boolean
}) {
  const { t } = useAlbumLocale()

  if (slot.kind === 'empty') {
    return (
      <div className="album-slot album-slot-empty">
        <Icon name="image" size={28} />
        <span className="album-slot-empty-label">{t('albumNoPhoto')}</span>
        {!readOnly && (
          <Link className="album-slot-add" to={`/babies/${babyId}#milestone-${slot.milestoneId}`}>
            <Icon name="plus" size={14} />
            {t('albumAddPhoto')}
          </Link>
        )}
      </div>
    )
  }

  const baseLabel =
    slot.kind === 'image'
      ? t('milestoneMediaView')
      : slot.kind === 'video'
        ? t('albumPlayVideo')
        : t('albumPlayAudio')
  const label = overflow > 0 ? `${baseLabel} · ${t('albumMoreMedia', { count: overflow })}` : baseLabel

  return (
    <button
      type="button"
      className={`album-slot album-slot-${slot.kind}`}
      onClick={() => onOpen(slot)}
      aria-label={`${title} — ${label}`}
    >
      {slot.kind === 'image' && <img src={slot.previewUrl} alt="" loading="lazy" />}
      {slot.kind === 'video' && (
        <video src={`${slot.url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden />
      )}

      {slot.kind === 'audio' && (
        <span className="album-slot-audio-art" aria-hidden>
          <Icon name="music" size={30} />
          <span className="album-slot-caption">{t('albumAudio')}</span>
          <span className="album-slot-play">
            <Icon name="play" size={18} />
          </span>
        </span>
      )}
      {slot.kind === 'video' && (
        <span className="album-slot-play album-slot-play-overlay" aria-hidden>
          <Icon name="play" size={18} />
        </span>
      )}
      {overflow > 0 && (
        <span className="album-slot-more" aria-hidden>
          +{overflow}
        </span>
      )}
    </button>
  )
}

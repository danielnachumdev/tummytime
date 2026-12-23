import type { WrappedReport } from '../../api'
import { BabyAvatar } from '../../components/BabyAvatar'
import { DirectionalRange } from '../../components/DirectionalRange'
import { useAlbumLocale } from '../../components/AlbumLocaleContext'
import { formatDate } from '../../lib/format'
import {
  formatHourLabel,
  percentShare,
  type WrappedSlide,
} from '../../lib/wrappedSlides'

export function WrappedSlideBody({
  slide,
  report,
  lang,
  periodLabel,
}: {
  slide: WrappedSlide
  report: WrappedReport
  lang: string
  periodLabel?: string
}) {
  const { t } = useAlbumLocale()
  const period =
    periodLabel ??
    (report.period_kind === 'year' && report.year != null
      ? t('wrappedYearLabel', { year: report.year })
      : report.period_kind === 'range'
        ? t('celebratePeriodLabel')
        : t('wrappedAllTimeLabel'))

  switch (slide.kind) {
    case 'intro':
      return (
        <>
          <div className="wrapped-avatar-row">
            <BabyAvatar
              name={report.baby_name}
              sex={null}
              avatarUrl={report.avatar_url}
              size="lg"
            />
          </div>
          <p className="wrapped-kicker">{period}</p>
          <h2 className="wrapped-title">
            {report.period_kind === 'range'
              ? t('celebrateIntroTitle', { name: report.baby_name })
              : t('wrappedIntroTitle', { name: report.baby_name })}
          </h2>
          <p className="wrapped-body">
            {t('wrappedIntroBody', {
              from: formatDate(report.range_start, lang),
              to: formatDate(report.range_end, lang),
            })}
          </p>
          {!report.enough_data && (
            <p className="wrapped-hint">{t('wrappedNotEnoughHint')}</p>
          )}
        </>
      )
    case 'totals':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedTotalsKicker')}</p>
          <p className="wrapped-stat">{report.total_events}</p>
          <span className="wrapped-stat-unit">{t('wrappedTotalsUnit')}</span>
          <p className="wrapped-body">{t('wrappedTotalsBody')}</p>
        </>
      )
    case 'feedsDiapers':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedCareKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedCareTitle')}</h2>
          <div className="wrapped-split">
            <div className="wrapped-chip" data-tone="feed-left">
              <span className="wrapped-chip-value">{report.feeds_total}</span>
              <span className="wrapped-chip-label">{t('feeds')}</span>
            </div>
            <div className="wrapped-chip" data-tone="poop">
              <span className="wrapped-chip-value">{report.diapers_total}</span>
              <span className="wrapped-chip-label">{t('diapers')}</span>
            </div>
            {report.sleep_total > 0 && (
              <div className="wrapped-chip" data-tone="sleep">
                <span className="wrapped-chip-value">{report.sleep_total}</span>
                <span className="wrapped-chip-label">{t('sleep')}</span>
              </div>
            )}
          </div>
          {(report.feed_left > 0 || report.feed_right > 0 || report.feed_bottle > 0) && (
            <div className="wrapped-split">
              <div className="wrapped-chip" data-tone="feed-left">
                <span className="wrapped-chip-value">{report.feed_left}</span>
                <span className="wrapped-chip-label">{t('feedLeft')}</span>
              </div>
              <div className="wrapped-chip" data-tone="feed-right">
                <span className="wrapped-chip-value">{report.feed_right}</span>
                <span className="wrapped-chip-label">{t('feedRight')}</span>
              </div>
              <div className="wrapped-chip" data-tone="feed-bottle">
                <span className="wrapped-chip-value">{report.feed_bottle}</span>
                <span className="wrapped-chip-label">{t('feedBottle')}</span>
              </div>
            </div>
          )}
          {report.feed_streak_days > 1 && (
            <p className="wrapped-body">
              {t('wrappedFeedStreak', { days: report.feed_streak_days })}
            </p>
          )}
        </>
      )
    case 'busiestDay':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedBusiestKicker')}</p>
          <p className="wrapped-stat">{report.busiest_day_count}</p>
          <span className="wrapped-stat-unit">{t('wrappedBusiestUnit')}</span>
          <p className="wrapped-body">
            {t('wrappedBusiestBody', {
              date: report.busiest_day ? formatDate(report.busiest_day, lang) : '',
            })}
          </p>
          {report.busiest_hour != null && (
            <p className="wrapped-hint">
              {t('wrappedBusiestHour', { hour: formatHourLabel(report.busiest_hour) })}
            </p>
          )}
        </>
      )
    case 'nightShift':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedNightKicker')}</p>
          <p className="wrapped-stat">{report.night_events}</p>
          <span className="wrapped-stat-unit">{t('wrappedNightUnit')}</span>
          <p className="wrapped-body">
            {report.night_share != null
              ? t('wrappedNightBody', { percent: percentShare(report.night_share) })
              : t('wrappedNightBodyPlain')}
          </p>
        </>
      )
    case 'reporters':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedReportersKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedReportersTitle')}</h2>
          <p className="wrapped-body">{t('wrappedReportersBody')}</p>
          <div className="wrapped-reporters">
            {report.reporters.map((r) => (
              <div key={r.user_id} className="wrapped-reporter">
                <span className="wrapped-reporter-name">{r.display_name}</span>
                <span className="wrapped-reporter-count">{r.event_count}</span>
                <div className="wrapped-reporter-bar" aria-hidden>
                  <span style={{ width: `${percentShare(r.share)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )
    case 'milestones':
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedMilestonesKicker')}</p>
          <h2 className="wrapped-title">
            {t('wrappedMilestonesTitle', { count: report.milestone_count })}
          </h2>
          {report.media_count > 0 && (
            <p className="wrapped-body">
              {t('wrappedMilestonesMedia', { count: report.media_count })}
            </p>
          )}
          {report.milestones.length > 0 && (
            <ul className="wrapped-milestone-list">
              {report.milestones.map((m) => (
                <li key={m.id} className="wrapped-milestone-title">
                  {m.title}
                </li>
              ))}
            </ul>
          )}
        </>
      )
    case 'photo': {
      const photos = report.photos ?? []
      const photo = photos[slide.photoIndex ?? -1]
      if (!photo) return null
      const total = photos.length
      const index = (slide.photoIndex ?? 0) + 1
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedPhotoKicker')}</p>
          <img
            className="wrapped-photo"
            src={photo.image_url}
            alt=""
            loading="lazy"
            decoding="async"
          />
          <h2 className="wrapped-title">{photo.title}</h2>
          <p className="wrapped-body">
            {t('wrappedPhotoBody', { index, total })}
          </p>
        </>
      )
    }
    case 'growth': {
      const g = report.growth
      if (!g) return null
      return (
        <>
          <p className="wrapped-kicker">{t('wrappedGrowthKicker')}</p>
          <h2 className="wrapped-title">{t('wrappedGrowthTitle')}</h2>
          <div className="wrapped-split">
            {g.start_weight_kg != null && g.end_weight_kg != null && (
              <div className="wrapped-chip" data-tone="brand">
                <span className="wrapped-chip-value">
                  <DirectionalRange start={g.start_weight_kg} end={g.end_weight_kg} />
                </span>
                <span className="wrapped-chip-label">{t('wrappedGrowthWeight')}</span>
              </div>
            )}
            {g.start_height_cm != null && g.end_height_cm != null && (
              <div className="wrapped-chip" data-tone="brand">
                <span className="wrapped-chip-value">
                  <DirectionalRange start={g.start_height_cm} end={g.end_height_cm} />
                </span>
                <span className="wrapped-chip-label">{t('wrappedGrowthHeight')}</span>
              </div>
            )}
          </div>
          <p className="wrapped-body">{t('wrappedGrowthBody')}</p>
        </>
      )
    }
    case 'closing':
      return (
        <>
          <p className="wrapped-kicker">{t('brand')}</p>
          <h2 className="wrapped-title">{t('wrappedClosingTitle', { name: report.baby_name })}</h2>
          <p className="wrapped-body">{t('wrappedClosingBody')}</p>
        </>
      )
    default:
      return null
  }
}

/**
 * Derive story slides from a WrappedReport. Empty domains are skipped.
 * Copy should stay “you logged…” — never claim what the baby “did”.
 */

import type { WrappedReport } from '../api'

export type WrappedSlideKind =
  | 'intro'
  | 'totals'
  | 'feedsDiapers'
  | 'busiestDay'
  | 'nightShift'
  | 'reporters'
  | 'milestones'
  | 'photo'
  | 'growth'
  | 'closing'

export type WrappedSlide = {
  kind: WrappedSlideKind
  photoIndex?: number
}

export function wrappedSlideKey(slide: WrappedSlide, index: number): string {
  if (slide.kind === 'photo') return `photo-${slide.photoIndex ?? index}`
  return slide.kind
}

export function buildWrappedSlides(report: WrappedReport): WrappedSlide[] {
  if (!report.enough_data) {
    return [{ kind: 'intro' }, { kind: 'closing' }]
  }

  const slides: WrappedSlide[] = [{ kind: 'intro' }, { kind: 'totals' }]

  if (report.feeds_total > 0 || report.diapers_total > 0 || report.sleep_total > 0) {
    slides.push({ kind: 'feedsDiapers' })
  }
  if (report.busiest_day && report.busiest_day_count > 0) {
    slides.push({ kind: 'busiestDay' })
  }
  if (report.night_events > 0) {
    slides.push({ kind: 'nightShift' })
  }
  if (report.reporters.length >= 2) {
    slides.push({ kind: 'reporters' })
  }
  if (report.milestone_count > 0 || report.milestones.length > 0) {
    slides.push({ kind: 'milestones' })
  }
  const photos = report.photos ?? []
  photos.forEach((_, photoIndex) => {
    slides.push({ kind: 'photo', photoIndex })
  })
  if (report.growth) {
    slides.push({ kind: 'growth' })
  }

  slides.push({ kind: 'closing' })
  return slides
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24
  return `${String(h).padStart(2, '0')}:00`
}

export function percentShare(share: number): number {
  return Math.round(share * 100)
}

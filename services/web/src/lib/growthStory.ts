/** Pure growth-story model from measurements + optional birth stats. */

export type GrowthMeasurementLike = {
  recorded_at: string
  weight_kg: number | null
  height_cm: number | null
  weight_percentile: number | null
  height_percentile: number | null
}

export type GrowthBabyLike = {
  name: string
  birth_date: string
  birth_weight_kg: number | null
  birth_height_cm: number | null
  avatar_url: string | null
}

export type GrowthArc = {
  startValue: number
  endValue: number
  startAt: string
  endAt: string
  startPercentile: number | null
  endPercentile: number | null
}

export type GrowthPoint = {
  at: string
  value: number
  percentile: number | null
}

export type GrowthStoryModel = {
  enough: boolean
  rangeStart: string | null
  rangeEnd: string | null
  weight: GrowthArc | null
  height: GrowthArc | null
  weightPoints: GrowthPoint[]
  heightPoints: GrowthPoint[]
  daysSinceLast: number | null
  lastAt: string | null
}

function dayMs(iso: string): number {
  return new Date(iso).getTime()
}

function metricPoints(
  ordered: GrowthMeasurementLike[],
  valueOf: (row: GrowthMeasurementLike) => number | null,
  percentileOf: (row: GrowthMeasurementLike) => number | null,
  birthAt: string,
  birthValue: number | null,
): GrowthPoint[] {
  const points: GrowthPoint[] = []
  if (birthValue != null) {
    points.push({ at: birthAt, value: birthValue, percentile: null })
  }
  for (const row of ordered) {
    const value = valueOf(row)
    if (value == null) continue
    points.push({ at: row.recorded_at, value, percentile: percentileOf(row) })
  }
  return points
}

export function buildGrowthStory(
  baby: GrowthBabyLike,
  measurements: GrowthMeasurementLike[],
  now = new Date(),
): GrowthStoryModel {
  const ordered = [...measurements].sort((a, b) => dayMs(a.recorded_at) - dayMs(b.recorded_at))
  const withWeight = ordered.filter((m) => m.weight_kg != null)
  const withHeight = ordered.filter((m) => m.height_cm != null)

  let weight: GrowthArc | null = null
  if (withWeight.length >= 2) {
    const first = withWeight[0]!
    const last = withWeight[withWeight.length - 1]!
    weight = {
      startValue: first.weight_kg!,
      endValue: last.weight_kg!,
      startAt: first.recorded_at,
      endAt: last.recorded_at,
      startPercentile: first.weight_percentile,
      endPercentile: last.weight_percentile,
    }
  } else if (baby.birth_weight_kg != null && withWeight.length === 1) {
    const last = withWeight[0]!
    weight = {
      startValue: baby.birth_weight_kg,
      endValue: last.weight_kg!,
      startAt: baby.birth_date,
      endAt: last.recorded_at,
      startPercentile: null,
      endPercentile: last.weight_percentile,
    }
  }

  let height: GrowthArc | null = null
  if (withHeight.length >= 2) {
    const first = withHeight[0]!
    const last = withHeight[withHeight.length - 1]!
    height = {
      startValue: first.height_cm!,
      endValue: last.height_cm!,
      startAt: first.recorded_at,
      endAt: last.recorded_at,
      startPercentile: first.height_percentile,
      endPercentile: last.height_percentile,
    }
  } else if (baby.birth_height_cm != null && withHeight.length === 1) {
    const last = withHeight[0]!
    height = {
      startValue: baby.birth_height_cm,
      endValue: last.height_cm!,
      startAt: baby.birth_date,
      endAt: last.recorded_at,
      startPercentile: null,
      endPercentile: last.height_percentile,
    }
  }

  const lastAny = ordered.length ? ordered[ordered.length - 1]! : null
  const lastAt = lastAny?.recorded_at ?? null
  const daysSinceLast =
    lastAt != null ? Math.max(0, Math.floor((now.getTime() - dayMs(lastAt)) / 86400000)) : null

  const enough = weight != null || height != null
  const rangeStart = weight?.startAt ?? height?.startAt ?? null
  const rangeEnd = weight?.endAt ?? height?.endAt ?? lastAt
  const weightPoints = metricPoints(
    ordered,
    (row) => row.weight_kg,
    (row) => row.weight_percentile,
    baby.birth_date,
    baby.birth_weight_kg,
  )
  const heightPoints = metricPoints(
    ordered,
    (row) => row.height_cm,
    (row) => row.height_percentile,
    baby.birth_date,
    baby.birth_height_cm,
  )

  return {
    enough,
    rangeStart,
    rangeEnd,
    weight,
    height,
    weightPoints,
    heightPoints,
    daysSinceLast,
    lastAt,
  }
}

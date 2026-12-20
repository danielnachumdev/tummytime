export type ExerciseInfographicId =
  | 'tummyTime'
  | 'bicycleLegs'
  | 'uprightHold'
  | 'sideLying'
  | 'reachTummy'
  | 'assistedRoll'
  | 'supportedSit'
  | 'pullToSit'
  | 'sitReach'
  | 'tummyPivot'
  | 'handsKnees'
  | 'supportedStand'
  | 'crawlToy'
  | 'pullToStand'
  | 'cruise'
  | 'squatPickup'
  | 'walkSupport'
  | 'pushPull'
  | 'ballRoll'
  | 'climbCushion'
  | 'kickBall'
  | 'carryWalk'
  | 'lowStep'
  | 'danceFreeze'
  | 'jumpLow'
  | 'throwBall'
  | 'cushionPath'
  | 'runStop'

export type BabyExercise = {
  key: string
  bandKey: string
  daysFrom: number
  daysTo: number
  infographic: ExerciseInfographicId
  titleKey: string
  summaryKey: string
  stepKeys: [string, string, string]
  minutesMin: number
  minutesMax: number
}

function exercise(
  key: string,
  bandKey: string,
  daysFrom: number,
  daysTo: number,
  infographic: ExerciseInfographicId,
  minutesMin: number,
  minutesMax: number,
): BabyExercise {
  return {
    key,
    bandKey,
    daysFrom,
    daysTo,
    infographic,
    titleKey: `${key}Title`,
    summaryKey: `${key}Summary`,
    stepKeys: [`${key}Step1`, `${key}Step2`, `${key}Step3`],
    minutesMin,
    minutesMax,
  }
}

/** Age-matched play ideas. Inclusive day ranges; later bands start the day after the previous. */
export const BABY_EXERCISES: BabyExercise[] = [
  exercise('exTummyTime', '0_3', 0, 89, 'tummyTime', 1, 5),
  exercise('exBicycleLegs', '0_3', 0, 89, 'bicycleLegs', 1, 3),
  exercise('exUprightHold', '0_3', 0, 89, 'uprightHold', 2, 5),
  exercise('exSideLying', '0_3', 0, 89, 'sideLying', 2, 5),

  exercise('exReachTummy', '3_6', 90, 179, 'reachTummy', 3, 8),
  exercise('exAssistedRoll', '3_6', 90, 179, 'assistedRoll', 2, 5),
  exercise('exSupportedSit', '3_6', 90, 179, 'supportedSit', 2, 6),
  exercise('exPullToSit', '3_6', 90, 179, 'pullToSit', 1, 3),

  exercise('exSitReach', '6_9', 180, 269, 'sitReach', 3, 8),
  exercise('exTummyPivot', '6_9', 180, 269, 'tummyPivot', 3, 8),
  exercise('exHandsKnees', '6_9', 180, 269, 'handsKnees', 2, 6),
  exercise('exSupportedStand', '6_9', 180, 269, 'supportedStand', 1, 4),

  exercise('exCrawlToy', '9_12', 270, 364, 'crawlToy', 3, 10),
  exercise('exPullToStand', '9_12', 270, 364, 'pullToStand', 2, 6),
  exercise('exCruise', '9_12', 270, 364, 'cruise', 2, 6),
  exercise('exSquatPickup', '9_12', 270, 364, 'squatPickup', 2, 5),

  exercise('exWalkSupport', '12_18', 365, 547, 'walkSupport', 3, 10),
  exercise('exPushPull', '12_18', 365, 547, 'pushPull', 3, 8),
  exercise('exBallRoll', '12_18', 365, 547, 'ballRoll', 3, 8),
  exercise('exClimbCushion', '12_18', 365, 547, 'climbCushion', 3, 8),

  exercise('exKickBall', '18_24', 548, 729, 'kickBall', 3, 8),
  exercise('exCarryWalk', '18_24', 548, 729, 'carryWalk', 3, 8),
  exercise('exLowStep', '18_24', 548, 729, 'lowStep', 2, 6),
  exercise('exDanceFreeze', '18_24', 548, 729, 'danceFreeze', 3, 8),

  exercise('exJumpLow', '24plus', 730, Number.POSITIVE_INFINITY, 'jumpLow', 2, 6),
  exercise('exThrowBall', '24plus', 730, Number.POSITIVE_INFINITY, 'throwBall', 3, 8),
  exercise('exCushionPath', '24plus', 730, Number.POSITIVE_INFINITY, 'cushionPath', 4, 10),
  exercise('exRunStop', '24plus', 730, Number.POSITIVE_INFINITY, 'runStop', 3, 8),
]

export function exercisesForAge(ageDays: number): BabyExercise[] {
  return BABY_EXERCISES.filter((item) => ageDays >= item.daysFrom && ageDays <= item.daysTo)
}

export function exercisesForBand(bandKey: string): BabyExercise[] {
  return BABY_EXERCISES.filter((item) => item.bandKey === bandKey)
}

export function exerciseBandKey(ageDays: number): string {
  return exercisesForAge(ageDays)[0]?.bandKey ?? '24plus'
}

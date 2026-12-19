import type { IconName } from '../../components/Icon'

export const REMINDER_META: Record<string, { titleKey: string; bodyKey: string; icon: IconName }> = {
  feed_gap: { titleKey: 'reminderFeedGap', bodyKey: 'reminderFeedGapHint', icon: 'breastLeft' },
  diaper_gap: { titleKey: 'reminderDiaperGap', bodyKey: 'reminderDiaperGapHint', icon: 'poop' },
  daily_tip: { titleKey: 'reminderDailyTip', bodyKey: 'reminderDailyTipHint', icon: 'bulb' },
  measurement_cadence: {
    titleKey: 'reminderMeasurement',
    bodyKey: 'reminderMeasurementHint',
    icon: 'scale',
  },
  custom: { titleKey: 'customReminder', bodyKey: 'reminderCustomHint', icon: 'bell' },
}

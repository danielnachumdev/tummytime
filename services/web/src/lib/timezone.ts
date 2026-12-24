/** Browser and account time zone helpers. Day grouping uses the active zone. */

let activeZone: string | null = null

export function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function setActiveTimeZone(zone: string | null): void {
  activeZone = zone
}

export function activeTimeZone(): string {
  return activeZone || detectTimeZone()
}

export type ZonedParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export function zonedParts(date: Date, timeZone = activeTimeZone()): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0')
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second'),
  }
}

/** Instant of local midnight for the calendar day that contains `date`. */
export function startOfZonedDay(date: Date, timeZone = activeTimeZone()): Date {
  const parts = zonedParts(date, timeZone)
  return zonedMidnight(parts.year, parts.month, parts.day, timeZone)
}

export function zonedMidnight(
  year: number,
  month: number,
  day: number,
  timeZone = activeTimeZone(),
): Date {
  let utc = Date.UTC(year, month - 1, day, 0, 0, 0)
  for (let i = 0; i < 4; i += 1) {
    const parts = zonedParts(new Date(utc), timeZone)
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const wanted = Date.UTC(year, month - 1, day, 0, 0, 0)
    utc += wanted - asUtc
  }
  return new Date(utc)
}

export function addZonedDays(date: Date, days: number, timeZone = activeTimeZone()): Date {
  const parts = zonedParts(date, timeZone)
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return zonedMidnight(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    timeZone,
  )
}

export function supportedTimeZones(): string[] {
  const detected = detectTimeZone()
  try {
    const zones = Intl.supportedValuesOf?.('timeZone')
    if (zones?.length) return zones
  } catch {
    // Older engines omit the IANA list.
  }
  return [detected]
}

export function effectiveTimeZone(preferences: Record<string, unknown> | undefined): string {
  const mode = preferences?.timezone_mode
  const override = preferences?.timezone
  if (mode === 'manual' && typeof override === 'string' && override) return override
  const effective = preferences?.effective_timezone
  if (typeof effective === 'string' && effective) return effective
  const detected = preferences?.detected_timezone
  if (typeof detected === 'string' && detected) return detected
  return detectTimeZone()
}

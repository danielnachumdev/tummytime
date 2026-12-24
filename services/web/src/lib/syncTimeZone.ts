import { api, type User } from '../api'
import { detectTimeZone, effectiveTimeZone, setActiveTimeZone } from './timezone'

/** Apply the account zone, and save the browser zone when it changed. */
export async function syncUserTimeZone(user: User): Promise<User> {
  setActiveTimeZone(effectiveTimeZone(user.preferences))
  const detected = detectTimeZone()
  if (user.preferences?.detected_timezone === detected) return user
  try {
    const next = await api.patchPreferences({ detected_timezone: detected })
    setActiveTimeZone(effectiveTimeZone(next.preferences))
    return next
  } catch {
    return user
  }
}

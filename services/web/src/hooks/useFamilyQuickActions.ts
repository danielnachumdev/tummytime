import { useEffect, useState } from 'react'
import { api, type FeedLoggingMode } from '../api'
import {
  DEFAULT_QUICK_ACTIONS,
  enabledQuickKinds,
  isCareKind,
  type CareKindMeta,
} from '../lib/careKinds'

export type FamilyCarePrefs = {
  quickKinds: CareKindMeta[]
  feedLogging: FeedLoggingMode
  /** Stays false until preferences load, so pumping never flashes in. */
  pumpingEnabled: boolean
}

/** Family quick-action tiles and feed logging mode. */
export function useFamilyQuickActions(): CareKindMeta[] {
  return useFamilyCarePrefs().quickKinds
}

export function useFamilyCarePrefs(): FamilyCarePrefs {
  const [enabled, setEnabled] = useState<string[]>(DEFAULT_QUICK_ACTIONS)
  const [feedLogging, setFeedLogging] = useState<FeedLoggingMode>('timestamp')
  const [pumpingEnabled, setPumpingEnabled] = useState(false)

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) {
          setEnabled(prefs.quick_actions.filter(isCareKind))
          setFeedLogging(prefs.feed_logging === 'timer' ? 'timer' : 'timestamp')
          setPumpingEnabled(prefs.pumping_enabled === true)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEnabled([...DEFAULT_QUICK_ACTIONS])
          setFeedLogging('timestamp')
          setPumpingEnabled(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { quickKinds: enabledQuickKinds(enabled), feedLogging, pumpingEnabled }
}

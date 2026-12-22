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
}

/** Family quick-action tiles and feed logging mode. */
export function useFamilyQuickActions(): CareKindMeta[] {
  return useFamilyCarePrefs().quickKinds
}

export function useFamilyCarePrefs(): FamilyCarePrefs {
  const [enabled, setEnabled] = useState<string[]>(DEFAULT_QUICK_ACTIONS)
  const [feedLogging, setFeedLogging] = useState<FeedLoggingMode>('timestamp')

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) {
          setEnabled(prefs.quick_actions.filter(isCareKind))
          setFeedLogging(prefs.feed_logging === 'timer' ? 'timer' : 'timestamp')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEnabled([...DEFAULT_QUICK_ACTIONS])
          setFeedLogging('timestamp')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { quickKinds: enabledQuickKinds(enabled), feedLogging }
}

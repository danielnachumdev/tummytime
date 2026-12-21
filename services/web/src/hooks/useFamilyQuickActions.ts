import { useEffect, useState } from 'react'
import { api } from '../api'
import {
  DEFAULT_QUICK_ACTIONS,
  enabledQuickKinds,
  isCareKind,
  type CareKindMeta,
} from '../lib/careKinds'

/** Family quick-action tiles. Falls back to the original tiles if the setting cannot load. */
export function useFamilyQuickActions(): CareKindMeta[] {
  const [enabled, setEnabled] = useState<string[]>(DEFAULT_QUICK_ACTIONS)

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) setEnabled(prefs.quick_actions.filter(isCareKind))
      })
      .catch(() => {
        if (!cancelled) setEnabled([...DEFAULT_QUICK_ACTIONS])
      })
    return () => {
      cancelled = true
    }
  }, [])

  return enabledQuickKinds(enabled)
}

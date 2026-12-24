import { useEffect, useState } from 'react'
import { api } from '../api'
import {
  DEFAULT_QUICK_ACTIONS,
  enabledQuickKinds,
  isCareKind,
  type CareKindMeta,
} from '../lib/careKinds'

export type FamilyCarePrefs = {
  quickKinds: CareKindMeta[]
  /** Stays false until preferences load, so pumping never flashes in. */
  pumpingEnabled: boolean
}

/** Family quick-action tiles. */
export function useFamilyQuickActions(): CareKindMeta[] {
  return useFamilyCarePrefs().quickKinds
}

export function useFamilyCarePrefs(): FamilyCarePrefs {
  const [enabled, setEnabled] = useState<string[]>(DEFAULT_QUICK_ACTIONS)
  const [pumpingEnabled, setPumpingEnabled] = useState(false)

  useEffect(() => {
    let cancelled = false
    void api
      .familyPreferences()
      .then((prefs) => {
        if (!cancelled) {
          setEnabled(prefs.quick_actions.filter(isCareKind))
          setPumpingEnabled(prefs.pumping_enabled === true)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEnabled([...DEFAULT_QUICK_ACTIONS])
          setPumpingEnabled(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { quickKinds: enabledQuickKinds(enabled), pumpingEnabled }
}

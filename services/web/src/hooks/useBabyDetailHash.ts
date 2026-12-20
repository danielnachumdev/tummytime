import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import type { Baby, Milestone, MilestoneKind } from '../api'

type MomentKind = MilestoneKind

export function useBabyDetailHash(
  hash: string,
  baby: Baby | null,
  milestones: Milestone[],
  timelineMilestones: Milestone[],
  editingAvatar: boolean,
  setMomentKind: Dispatch<SetStateAction<MomentKind>>,
  setAddingMoment: Dispatch<SetStateAction<boolean>>,
  setEditingAvatar: Dispatch<SetStateAction<boolean>>,
) {
  const focusMilestoneId = Number(/^#milestone-(\d+)$/.exec(hash)?.[1] ?? NaN) || null
  const scrolledHash = useRef<string | null>(null)

  useEffect(() => {
    if (focusMilestoneId == null) return
    const focused = milestones.find((m) => m.id === focusMilestoneId)
    if (focused) setMomentKind(focused.kind === 'memory' ? 'memory' : 'developmental')
    setAddingMoment(false)
  }, [focusMilestoneId, milestones, setMomentKind, setAddingMoment])

  useEffect(() => {
    if (hash === '#memories') setMomentKind('memory')
    if (hash === '#profile-photo') setEditingAvatar(true)
  }, [hash, setMomentKind, setEditingAvatar])

  useEffect(() => {
    if (!hash || scrolledHash.current === hash || !baby) return
    const target =
      focusMilestoneId != null
        ? `milestone-${focusMilestoneId}`
        : hash === '#milestones' || hash === '#memories'
          ? 'milestones'
          : hash === '#profile-photo'
            ? 'profile-photo'
            : hash === '#growth'
              ? 'growth'
              : hash === '#exercises'
                ? 'exercises'
                : null
    if (!target) return
    const el = document.getElementById(target)
    if (!el) return
    scrolledHash.current = hash
    el.scrollIntoView({ behavior: 'smooth', block: focusMilestoneId != null ? 'center' : 'start' })
  }, [hash, focusMilestoneId, baby, timelineMilestones, editingAvatar])

  return focusMilestoneId
}

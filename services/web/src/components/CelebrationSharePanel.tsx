import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { ShareLinkPanel } from './ShareLinkPanel'

type Props = {
  babyId: number
  celebrationKey: string
  open: boolean
  onClose: () => void
}

export function CelebrationSharePanel({ babyId, celebrationKey, open, onClose }: Props) {
  const { t } = useTranslation()
  const list = useCallback(
    () => api.listCelebrationShares(babyId, celebrationKey),
    [babyId, celebrationKey],
  )
  const create = useCallback(
    (body: { name: string; expires_at: string | null; lang?: 'en' | 'he' }) =>
      api.createCelebrationShare(babyId, celebrationKey, body),
    [babyId, celebrationKey],
  )
  const revoke = useCallback(
    (shareId: number) => api.revokeCelebrationShare(babyId, celebrationKey, shareId),
    [babyId, celebrationKey],
  )

  return (
    <ShareLinkPanel
      open={open}
      onClose={onClose}
      copy={{
        title: t('celebrateShareLinkTitle'),
        hint: t('celebrateShareLinkHint'),
        revealHint: t('celebrateShareLinkRevealHint'),
        emptyHint: t('celebrateShareLinkEmptyHint'),
      }}
      list={list}
      create={create}
      revoke={revoke}
    />
  )
}

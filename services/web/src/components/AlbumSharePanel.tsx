import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { ShareLinkPanel } from './ShareLinkPanel'

type Props = {
  babyId: number
  open: boolean
  onClose: () => void
}

export function AlbumSharePanel({ babyId, open, onClose }: Props) {
  const { t } = useTranslation()
  const list = useCallback(() => api.listAlbumShares(babyId), [babyId])
  const create = useCallback(
    (body: { name: string; expires_at: string | null; lang?: 'en' | 'he' }) =>
      api.createAlbumShare(babyId, body),
    [babyId],
  )
  const revoke = useCallback(
    (shareId: number) => api.revokeAlbumShare(babyId, shareId),
    [babyId],
  )

  return (
    <ShareLinkPanel
      open={open}
      onClose={onClose}
      copy={{
        title: t('albumShareTitle'),
        hint: t('albumShareHint'),
        revealHint: t('albumShareRevealHint'),
        emptyHint: t('albumShareEmptyListHint'),
      }}
      list={list}
      create={create}
      revoke={revoke}
    />
  )
}

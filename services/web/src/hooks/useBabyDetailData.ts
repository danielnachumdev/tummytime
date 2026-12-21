import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  api,
  type Baby,
  type CatalogMilestone,
  type Measurement,
  type Milestone,
  type Tip,
} from '../api'
import { useBabies } from '../babies'
import { errorMessage } from '../components/Feedback'
import { useToast } from '../components/Toast'
import { useTransferProgress } from './useTransferProgress'

export function useBabyDetailData(id: number) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const { refresh } = useBabies()
  const lang = i18n.language
  const [baby, setBaby] = useState<Baby | null>(null)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [catalog, setCatalog] = useState<CatalogMilestone[]>([])
  const [memoryCatalog, setMemoryCatalog] = useState<CatalogMilestone[]>([])
  const [tips, setTips] = useState<Tip[]>([])
  const [error, setError] = useState('')
  const [avatarBusy, setAvatarBusy] = useState(false)
  const avatarTransfer = useTransferProgress()
  const [editingAvatar, setEditingAvatar] = useState(false)
  const [editingNames, setEditingNames] = useState(false)

  const load = useCallback(async () => {
    try {
      const [b, m, ms, cat, memCat, tipList] = await Promise.all([
        api.getBaby(id),
        api.listMeasurements(id),
        api.listMilestones(id),
        api.milestoneCatalog(),
        api.memoryCatalog(),
        api.listTips(id, lang),
      ])
      setBaby(b)
      setMeasurements(m)
      setMilestones(ms)
      setCatalog(cat)
      setMemoryCatalog(memCat)
      setTips(tipList)
      setError('')
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    }
  }, [id, lang, t])

  useEffect(() => {
    void load()
  }, [load])

  async function uploadAvatar(file: File) {
    setAvatarBusy(true)
    setError('')
    try {
      const updated = await api.uploadBabyAvatar(id, file, {
        onProgress: avatarTransfer.onProgress,
      })
      setBaby(updated)
      await refresh()
      toast({ message: t('photoUpdated') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      avatarTransfer.clearProgress()
      setAvatarBusy(false)
    }
  }

  async function removeAvatar() {
    setAvatarBusy(true)
    setError('')
    try {
      const updated = await api.deleteBabyAvatar(id)
      setBaby(updated)
      await refresh()
      toast({ message: t('photoRemoved') })
    } catch (err) {
      setError(errorMessage(err, t('genericError')))
    } finally {
      setAvatarBusy(false)
    }
  }

  async function saveBabyNames(updated: Baby) {
    setBaby(updated)
    setEditingNames(false)
    await refresh()
    toast({ message: t('babyNamesUpdated') })
  }

  return {
    baby,
    measurements,
    milestones,
    catalog,
    memoryCatalog,
    tips,
    error,
    setError,
    load,
    lang,
    avatarBusy,
    avatarProgress: avatarTransfer.progress,
    editingAvatar,
    setEditingAvatar,
    editingNames,
    setEditingNames,
    uploadAvatar,
    removeAvatar,
    saveBabyNames,
  }
}

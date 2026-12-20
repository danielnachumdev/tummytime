import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  api,
  type AdminFamily,
  type AdminInvite,
  type AdminRole,
  type AdminUser,
  type BetaAccessRequest,
  type Permission,
} from '../api'
import { errorMessage } from '../components/Feedback'
import { useToast } from '../components/Toast'

export type AdminData = {
  users: AdminUser[]
  families: AdminFamily[]
  roles: AdminRole[]
  permissions: Permission[]
  invites: AdminInvite[]
  betaRequests: BetaAccessRequest[]
}

export type AdminRun = (
  key: string,
  action: () => Promise<void>,
  successMessage?: string,
) => Promise<boolean>

export type AdminSectionProps = {
  data: AdminData
  busy: string | null
  run: AdminRun
}

export function useAdminConsole() {
  const { t } = useTranslation()
  const toast = useToast()
  const [data, setData] = useState<AdminData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [users, families, roles, permissions, invites, betaRequests] = await Promise.all([
      api.admin.listUsers(),
      api.admin.listFamilies(),
      api.admin.listRoles(),
      api.admin.listPermissions(),
      api.admin.listInvites(),
      api.admin.listBetaRequests(),
    ])
    setData({ users, families, roles, permissions, invites, betaRequests })
  }, [])

  useEffect(() => {
    void reload().catch((err: unknown) => setError(errorMessage(err, t('adminLoadFailed'))))
  }, [reload, t])

  const run = useCallback<AdminRun>(
    async (key, action, successMessage) => {
      setError('')
      setBusy(key)
      try {
        await action()
        await reload()
        if (successMessage) toast({ message: successMessage })
        return true
      } catch (err) {
        setError(errorMessage(err, t('genericError')))
        return false
      } finally {
        setBusy(null)
      }
    },
    [reload, t, toast],
  )

  return { data, error, setError, busy, setBusy, run }
}

import { Navigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { User } from '../api'
import { useAuth } from '../auth'
import { LoadingState, Notice } from '../components/Feedback'
import { PageHeader } from '../components/PageHeader'
import { SegmentedControl } from '../components/SegmentedControl'
import { AdminFamiliesSection } from './admin/AdminFamiliesSection'
import { AdminInvitesSection } from './admin/AdminInvitesSection'
import { AdminRolesSection } from './admin/AdminRolesSection'
import { AdminUsersSection } from './admin/AdminUsersSection'
import { useAdminConsole } from './admin/useAdminConsole'
import '../components/Field.css'
import './AdminAccessPage.css'

const TABS = ['users', 'roles', 'families', 'invites'] as const
type Tab = (typeof TABS)[number]

function asTab(value: string | null): Tab {
  return TABS.includes(value as Tab) ? (value as Tab) : 'users'
}

export function AdminAccessPage() {
  const { user } = useAuth()
  // Same outcome as an unknown route: non-admins get no hint the console exists.
  if (!user?.permissions?.includes('app:admin')) return <Navigate to="/" replace />
  return <AdminConsole user={user} />
}

function AdminConsole({ user }: { user: User }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = asTab(params.get('tab'))
  const { data, error, busy, run } = useAdminConsole()

  function selectTab(next: Tab) {
    setParams(next === 'users' ? {} : { tab: next }, { replace: true })
  }

  const section = data && { data, busy, run }

  return (
    <>
      <PageHeader title={t('adminTitle')} subtitle={t('adminSubtitle')} backTo="/settings" />
      <div className="admin-tabs">
        <SegmentedControl<Tab>
          label={t('adminTitle')}
          value={tab}
          onChange={selectTab}
          stretch
          options={[
            { value: 'users', label: t('adminTabUsers') },
            { value: 'roles', label: t('adminTabRoles') },
            { value: 'families', label: t('adminTabFamilies') },
            { value: 'invites', label: t('adminTabInvites') },
          ]}
        />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!section ? (
        <LoadingState />
      ) : tab === 'users' ? (
        <AdminUsersSection {...section} currentUserId={user.id} />
      ) : tab === 'roles' ? (
        <AdminRolesSection {...section} />
      ) : tab === 'families' ? (
        <AdminFamiliesSection {...section} currentFamilyId={user.family_id} />
      ) : (
        <AdminInvitesSection {...section} defaultFamilyId={user.family_id} />
      )}
    </>
  )
}

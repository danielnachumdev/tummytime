import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { User } from '../../api'
import { Disclosure } from '../../components/Disclosure'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User | null
  canAdmin: boolean
  canInvite: boolean
}

export function SettingsAccountPanel({ open, onOpenChange, user, canAdmin, canInvite }: Props) {
  const { t } = useTranslation()

  return (
    <Disclosure
      id="account"
      icon="user"
      label={t('account')}
      meta={user?.email ?? undefined}
      open={open}
      onOpenChange={onOpenChange}
    >
      {user && (
        <dl className="account-details">
          <div>
            <dt>{t('displayName')}</dt>
            <dd>{user.display_name}</dd>
          </div>
          <div>
            <dt>{t('email')}</dt>
            <dd>
              <bdi>{user.email}</bdi>
            </dd>
          </div>
          {user.family_name && (
            <div>
              <dt>{t('familyName')}</dt>
              <dd>{user.family_name}</dd>
            </div>
          )}
        </dl>
      )}
      <p className="settings-panel-hint">
        {canAdmin
          ? t('familyAccessAdminHint')
          : canInvite
            ? t('familyAccessInviteHint')
            : t('familyAccessHint')}
      </p>
      <p className="settings-panel-hint">
        <Link to="/privacy">{t('privacyLink')}</Link>
      </p>
    </Disclosure>
  )
}

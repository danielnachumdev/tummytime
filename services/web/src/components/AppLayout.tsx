import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth'

export function AppLayout() {
  const { t } = useTranslation()
  const { user } = useAuth()

  return (
    <div className="app-shell">
      <header>
        <h1 className="brand">{t('brand')}</h1>
        <p className="tagline">
          {user?.family_name ? `${user.family_name} · ${user.display_name}` : t('tagline')}
        </p>
      </header>
      <Outlet />
      <nav className="bottom-nav" aria-label="Primary">
        <NavLink to="/" end>
          {t('home')}
        </NavLink>
        <NavLink to="/music">{t('music')}</NavLink>
        <NavLink to="/settings">{t('settings')}</NavLink>
        <NavLink to="/settings#reminders">{t('reminders')}</NavLink>
        <NavLink to="/settings#invite">{t('invite')}</NavLink>
      </nav>
    </div>
  )
}

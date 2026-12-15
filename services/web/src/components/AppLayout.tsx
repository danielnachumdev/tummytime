import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { applyTheme, type ThemePreference } from '../lib/theme'
import { BabySwitcher } from './BabySwitcher'
import { Icon, type IconName } from './Icon'
import { ToastProvider } from './Toast'
import './AppLayout.css'

type NavItem = {
  key: string
  to: string
  label: string
  icon: IconName
  active: boolean
}

export function Logo() {
  return <img className="logo" src="/favicon.svg" alt="" width={32} height={32} draggable={false} />
}

function useNavItems(): NavItem[] {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { selected } = useBabies()
  const babyBase = selected ? `/babies/${selected.id}` : null
  const onLog = /^\/babies\/\d+\/log\/?$/.test(pathname)
  const onBaby = /^\/babies\/\d+\/?$/.test(pathname)

  return [
    { key: 'home', to: '/', label: t('home'), icon: 'home', active: pathname === '/' },
    {
      key: 'log',
      to: babyBase ? `${babyBase}/log` : '/',
      label: t('navLog'),
      icon: 'clock',
      active: onLog,
    },
    {
      key: 'growth',
      to: babyBase ?? '/',
      label: t('navGrowth'),
      icon: 'sprout',
      active: onBaby,
    },
    { key: 'music', to: '/music', label: t('music'), icon: 'music', active: pathname === '/music' },
    {
      key: 'settings',
      to: '/settings',
      label: t('settings'),
      icon: 'sliders',
      active:
        pathname === '/settings' || pathname === '/tokens' || pathname === '/admin',
    },
  ]
}

function NavLinks({ items }: { items: NavItem[] }) {
  return (
    <>
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          className={item.active ? 'nav-item active' : 'nav-item'}
          aria-current={item.active ? 'page' : undefined}
        >
          <Icon name={item.icon} size={22} />
          <span className="nav-label">{item.label}</span>
        </Link>
      ))}
    </>
  )
}

/** Applies server-side preferences once per signed-in user. */
function useSyncedPreferences() {
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const userId = user?.id
  useEffect(() => {
    if (!user) return
    const { theme, locale } = user.preferences ?? {}
    if (theme === 'light' || theme === 'dark' || theme === 'system') {
      applyTheme(theme as ThemePreference)
    }
    if ((locale === 'en' || locale === 'he') && locale !== i18n.language) {
      void i18n.changeLanguage(locale)
    }
    // Only on sign-in; later changes come from Settings, which updates both sides.
  }, [userId])
}

export function AppLayout() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const items = useNavItems()
  useSyncedPreferences()

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <ToastProvider>
      <div className="shell">
        <a className="skip-link" href="#main-content">
          {t('skipToContent')}
        </a>

        <aside className="sidebar">
          <div className="sidebar-inner">
            <Link to="/" className="brand">
              <Logo />
              <span className="brand-name">{t('brand')}</span>
            </Link>
            <BabySwitcher />
            <nav className="sidebar-nav" aria-label={t('mainNav')}>
              <NavLinks items={items} />
            </nav>
            {user && (
              <Link to="/settings" className="sidebar-footer">
                <span className="sidebar-avatar" aria-hidden="true">
                  <Icon name="user" size={18} />
                </span>
                <span className="sidebar-identity">
                  <span className="sidebar-user">{user.display_name}</span>
                  {user.family_name && <span className="sidebar-family">{user.family_name}</span>}
                </span>
              </Link>
            )}
          </div>
        </aside>

        <header className="topbar">
          <Link to="/" className="brand">
            <Logo />
            <span className="brand-name">{t('brand')}</span>
          </Link>
          <BabySwitcher compact />
        </header>

        <main className="content" id="main-content">
          <div className="page">
            <Outlet />
          </div>
        </main>

        <nav className="tabbar" aria-label={t('mainNav')}>
          <NavLinks items={items} />
        </nav>
      </div>
    </ToastProvider>
  )
}

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { useBabies } from '../babies'
import { applyTheme, coerceThemePreference } from '../lib/theme'
import { BabySwitcher } from './BabySwitcher'
import { Brand } from './Brand'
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

function useNavItems(): NavItem[] {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const { selected } = useBabies()
  const babyBase = selected ? `/babies/${selected.id}` : null
  const onLog = /^\/babies\/\d+\/(log|week)\/?$/.test(pathname)
  const onGrowth = /^\/babies\/\d+(\/growth-story)?\/?$/.test(pathname)
  const onMemories =
    /^\/babies\/\d+(\/(memories|album|firsts|wrapped)|\/celebrate\/[^/]+)\/?$/.test(pathname)
  const onActivities =
    pathname === '/activities' ||
    pathname === '/music' ||
    /^\/babies\/\d+\/(routine|exercises)\/?$/.test(pathname)

  return [
    {
      key: 'home',
      to: '/',
      label: t('home'),
      icon: 'home',
      active: pathname === '/' || pathname === '/pump',
    },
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
      active: onGrowth,
    },
    {
      key: 'memories',
      to: babyBase ? `${babyBase}/memories` : '/',
      label: t('navMemories'),
      icon: 'book',
      active: onMemories,
    },
    {
      key: 'activities',
      to: '/activities',
      label: t('navActivities'),
      icon: 'calendar',
      active: onActivities,
    },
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
    const pref = coerceThemePreference(theme)
    if (pref) applyTheme(pref)
    if ((locale === 'en' || locale === 'he') && locale !== i18n.language) {
      void i18n.changeLanguage(locale)
    }
    // Only on sign-in; later changes come from Settings, which updates both sides.
  }, [userId])
}

function useDesktopLayout() {
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches,
  )
  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)')
    const sync = () => setDesktop(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  return desktop
}

export function AppLayout() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { pathname, hash } = useLocation()
  const items = useNavItems()
  const desktop = useDesktopLayout()
  useSyncedPreferences()

  useEffect(() => {
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    if (target) target.scrollIntoView({ block: 'start' })
    else window.scrollTo({ top: 0 })
  }, [pathname, hash])

  return (
    <ToastProvider>
      <div className="shell">
        <a className="skip-link" href="#main-content">
          {t('skipToContent')}
        </a>

        <aside className="sidebar">
          <div className="sidebar-inner">
            <Brand />
            {desktop && <BabySwitcher />}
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
          <Brand />
          {!desktop && <BabySwitcher compact />}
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

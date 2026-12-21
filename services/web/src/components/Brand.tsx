import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppVersion, useAppVersion } from './AppVersion'
import './Brand.css'

export function Logo() {
  return <img className="logo" src="/favicon.svg" alt="" width={32} height={32} draggable={false} />
}

/** Logo + wordmark, with the running version beside them. Links home unless `static`. */
export function Brand({ static: isStatic = false }: { static?: boolean }) {
  const { t } = useTranslation()
  const info = useAppVersion()
  const content = (
    <>
      <Logo />
      <span className="brand-name">{t('brand')}</span>
    </>
  )
  return (
    <span className="brand-lockup">
      {isStatic ? (
        <span className="brand">{content}</span>
      ) : (
        <Link to="/" className="brand">
          {content}
        </Link>
      )}
      <AppVersion compact info={info} />
    </span>
  )
}

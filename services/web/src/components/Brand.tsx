import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import './Brand.css'

export function Logo() {
  return <img className="logo" src="/favicon.svg" alt="" width={32} height={32} draggable={false} />
}

/** Logo + wordmark. Links home unless `static` (e.g. signed-out shells). */
export function Brand({ static: isStatic = false }: { static?: boolean }) {
  const { t } = useTranslation()
  const content = (
    <>
      <Logo />
      <span className="brand-name">{t('brand')}</span>
    </>
  )
  if (isStatic) return <span className="brand">{content}</span>
  return (
    <Link to="/" className="brand">
      {content}
    </Link>
  )
}

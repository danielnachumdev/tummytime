import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../auth'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [familyName, setFamilyName] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const user =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, display_name: displayName, family_name: familyName })
      setUser(user)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <div className="app-shell hero-auth">
      <h1 className="brand">{t('brand')}</h1>
      <p className="tagline">{t('tagline')}</p>
      <form className="panel stack" onSubmit={onSubmit}>
        <h2>{mode === 'login' ? t('login') : t('register')}</h2>
        {mode === 'register' && (
          <>
            <label>
              {t('displayName')}
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </label>
            <label>
              {t('familyName')}
              <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} required />
            </label>
          </>
        )}
        <label>
          {t('email')}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          {t('password')}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" type="submit">
          {mode === 'login' ? t('login') : t('register')}
        </button>
        <p className="muted">
          {mode === 'login' ? (
            <Link to="/register">{t('register')}</Link>
          ) : (
            <Link to="/login">{t('login')}</Link>
          )}
        </p>
      </form>
    </div>
  )
}

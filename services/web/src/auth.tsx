import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, type User } from './api'
import { syncUserTimeZone } from './lib/syncTimeZone'
import { setActiveTimeZone } from './lib/timezone'

type AuthState = {
  user: User | null
  loading: boolean
  refresh: () => Promise<void>
  setUser: (user: User | null) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const setUser = useCallback((next: User | null) => {
    if (!next) {
      setActiveTimeZone(null)
      setUserState(null)
      return
    }
    setUserState(next)
    void syncUserTimeZone(next).then((synced) => {
      setUserState((current) => (current?.id === synced.id ? synced : current))
    })
  }, [])

  const refresh = useCallback(async () => {
    try {
      const me = await api.me()
      if (!me) {
        setActiveTimeZone(null)
        setUserState(null)
        return
      }
      setUserState(await syncUserTimeZone(me))
    } catch {
      setActiveTimeZone(null)
      setUserState(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo(
    () => ({ user, loading, refresh, setUser }),
    [user, loading, refresh, setUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside provider')
  return ctx
}

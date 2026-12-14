import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, type Baby } from './api'

const STORAGE_KEY = 'tummytime.baby'

type BabiesState = {
  babies: Baby[]
  loading: boolean
  selected: Baby | null
  select: (id: number) => void
  refresh: () => Promise<Baby[]>
}

const BabiesContext = createContext<BabiesState | null>(null)

function readSavedId(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? Number(raw) : null
  } catch {
    return null
  }
}

export function BabiesProvider({ children }: { children: ReactNode }) {
  const [babies, setBabies] = useState<Baby[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<number | null>(readSavedId)

  const refresh = useCallback(async () => {
    try {
      const list = await api.listBabies()
      setBabies(list)
      return list
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh().catch(() => setBabies([]))
  }, [refresh])

  const select = useCallback((id: number) => {
    setSelectedId(id)
    try {
      localStorage.setItem(STORAGE_KEY, String(id))
    } catch {
      /* ignore */
    }
  }, [])

  const selected = useMemo(
    () =>
      babies.find((b) => b.id === selectedId) ?? babies.find((b) => b.active) ?? babies[0] ?? null,
    [babies, selectedId],
  )

  const value = useMemo(
    () => ({ babies, loading, selected, select, refresh }),
    [babies, loading, selected, select, refresh],
  )

  return <BabiesContext.Provider value={value}>{children}</BabiesContext.Provider>
}

export function useBabies(): BabiesState {
  const ctx = useContext(BabiesContext)
  if (!ctx) throw new Error('useBabies outside provider')
  return ctx
}

/** Keeps the shell's selected baby in sync with a `/babies/:id` route. */
export function useRouteBaby(id: number) {
  const { select, selected } = useBabies()
  useEffect(() => {
    if (Number.isFinite(id) && id > 0 && selected?.id !== id) select(id)
  }, [id, select, selected?.id])
}

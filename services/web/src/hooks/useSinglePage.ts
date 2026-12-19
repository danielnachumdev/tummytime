import { useEffect, useState, type RefObject } from 'react'
import { SPREAD_MIN_WIDTH } from '../components/album-book/albumFlip'

export function useSinglePage(ref: RefObject<HTMLElement | null>, ready: boolean): boolean {
  const [single, setSingle] = useState(() => window.innerWidth < SPREAD_MIN_WIDTH)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSingle(el.clientWidth < SPREAD_MIN_WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, ready])
  return single
}

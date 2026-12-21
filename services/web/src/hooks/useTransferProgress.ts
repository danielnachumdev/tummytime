import { useCallback, useState } from 'react'
import type { TransferProgress, TransferProgressHandler } from '../lib/transferProgress'

/** Local progress state for one upload or download surface. */
export function useTransferProgress() {
  const [progress, setProgress] = useState<TransferProgress | null>(null)
  const onProgress = useCallback<TransferProgressHandler>((next) => {
    setProgress(next)
  }, [])
  const clearProgress = useCallback(() => {
    setProgress(null)
  }, [])
  return { progress, onProgress, clearProgress }
}

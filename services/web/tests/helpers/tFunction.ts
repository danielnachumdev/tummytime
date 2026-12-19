import type { TFunction } from 'i18next'

/** Minimal `t` stub that echoes the key and interpolation values. */
export const tStub = ((key: string, opts?: Record<string, unknown>) => {
  if (!opts) return key
  return `${key}:${JSON.stringify(opts)}`
}) as unknown as TFunction

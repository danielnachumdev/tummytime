import { refreshIfStaleBuild } from '../lib/buildRefresh'

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  void refreshIfStaleBuild(res).catch((err: unknown) => {
    console.warn('tummytime: stale-build refresh failed', err)
  })
  if (!res.ok) {
    throw new Error(await errorDetail(res))
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export async function errorDetail(res: Response): Promise<string> {
  let detail = res.statusText
  try {
    const body = await res.json()
    detail = body.detail || detail
  } catch {
    /* ignore */
  }
  return typeof detail === 'string' ? detail : JSON.stringify(detail)
}

/** Copy disk-backed File into memory so Safari+service-worker uploads don't send an empty body. */
export async function formDataWithFile(field: string, file: File): Promise<FormData> {
  const buffer = await file.arrayBuffer()
  const type = file.type || undefined
  const blob = new Blob([buffer], type ? { type } : undefined)
  const form = new FormData()
  form.append(field, blob, file.name || 'upload')
  return form
}

export async function downloadAttachment(
  path: string,
  fallbackFilename: string,
): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(path, { credentials: 'include' })
  if (!res.ok) {
    throw new Error(await errorDetail(res))
  }
  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') || ''
  const match = /filename="([^"]+)"/.exec(disposition)
  const filename = match?.[1] ?? fallbackFilename
  return { blob, filename }
}

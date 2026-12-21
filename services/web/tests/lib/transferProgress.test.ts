import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  parseTransferError,
  readDownloadBlob,
  transferProgress,
  transferRatio,
  xhrUpload,
} from '../../src/lib/transferProgress'
import { stubFetch } from '../helpers/fetchMock'
import { installFetchBackedXhr } from '../helpers/fetchBackedXhr'

afterEach(() => {
  vi.unstubAllGlobals()
  installFetchBackedXhr()
})

describe('transfer progress helpers', () => {
  it('clamps ratios and leaves unknown totals indeterminate', () => {
    expect(transferRatio(4, 8)).toBe(0.5)
    expect(transferRatio(12, 8)).toBe(1)
    expect(transferRatio(-1, 8)).toBe(0)
    expect(transferRatio(1, null)).toBeNull()
    expect(transferProgress('download', 'preparing').ratio).toBeNull()
    expect(transferProgress('upload', 'uploading', 2, 4).ratio).toBe(0.5)
  })

  it('parses JSON, nested, and plain upload errors', () => {
    expect(parseTransferError('Bad', JSON.stringify({ detail: 'Nope' }), 'fallback')).toBe('Nope')
    expect(parseTransferError('Bad', JSON.stringify({ detail: { code: 'x' } }), 'fallback')).toBe(
      '{"code":"x"}',
    )
    expect(parseTransferError('Bad', 'plain', 'fallback')).toBe('plain')
    expect(parseTransferError('Bad', '', 'fallback')).toBe('Bad')
  })

  it('streams a download body and reports bytes', async () => {
    const seen: Array<number | null> = []
    const blob = await readDownloadBlob(
      new Response('abcd', { headers: { 'Content-Length': '4', 'Content-Type': 'text/plain' } }),
      (progress) => seen.push(progress.ratio),
    )
    expect(await blob.text()).toBe('abcd')
    expect(seen.at(-1)).toBe(1)
  })

  it('falls back to blob() when the response has no stream', async () => {
    const res = new Response('zip')
    Object.defineProperty(res, 'body', { value: null })
    const blob = await readDownloadBlob(res)
    expect(await blob.text()).toBe('zip')
  })
})

describe('xhrUpload', () => {
  it('reports upload bytes through the shared callback', async () => {
    stubFetch(() => new Response('{"ok":true}', { status: 200 }))
    const phases: string[] = []
    const result = await xhrUpload('/api/v1/upload', new FormData(), {
      onProgress: (progress) => phases.push(`${progress.phase}:${progress.ratio}`),
      networkError: 'network',
      cancelledError: 'cancelled',
    })
    expect(result.status).toBe(200)
    expect(phases[0]).toBe('uploading:null')
    expect(phases).toContain('processing:null')
  })

  it('surfaces network and abort failures', async () => {
    stubFetch(() => Promise.reject(new Error('offline')))
    await expect(
      xhrUpload('/api/v1/upload', new FormData(), {
        networkError: 'network',
        cancelledError: 'cancelled',
      }),
    ).rejects.toThrow('network')
  })
})

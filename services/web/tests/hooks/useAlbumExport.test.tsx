import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAlbumExport } from '../../src/hooks/useAlbumExport'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useAlbumExport', () => {
  it('maps catalog rows and opens share or Lupa confirm flows', async () => {
    const { result } = renderHook(() => useAlbumExport(7, false, 4), { wrapper: AppProviders })
    act(() => {
      result.current.applyExportCatalog(
        [
          {
            type_id: 'share',
            label: 'Share',
            kind: 'link',
            requires_lupa_oauth: false,
            requires_pages: true,
          },
          {
            type_id: 'lupa_mcp',
            label: 'Online',
            kind: 'remote',
            requires_lupa_oauth: true,
            requires_pages: true,
          },
        ],
        { connected: true, oauth_available: true },
      )
    })
    expect(result.current.exportOptions).toHaveLength(2)
    expect(result.current.lupaConnected).toBe(true)

    act(() => result.current.chooseExportOption('share'))
    expect(result.current.sharePanelOpen).toBe(true)

    act(() => result.current.chooseExportOption('lupa_mcp'))
    expect(result.current.mcpConfirmOpen).toBe(true)
  })

  it('downloads an epb export and reports Lupa completion', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:epb')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    stubFetch((url) => {
      if (url.endsWith('.epb')) {
        return new Response('epb', {
          status: 200,
          headers: { 'Content-Disposition': 'attachment; filename="album.epb"' },
        })
      }
      return jsonResponse({
        ok: true,
        album_id: 'demo',
        baby_name: 'Demo Baby',
        uploaded: 3,
        unique_photos: 3,
        skipped: 0,
        open_url: 'https://example.com/album',
        closed: true,
        hint: 'done',
      })
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { result } = renderHook(() => useAlbumExport(7, false, 4), { wrapper: AppProviders })
    act(() => {
      result.current.applyExportCatalog(
        [
          {
            type_id: 'epb',
            label: 'Classic',
            kind: 'file',
            requires_lupa_oauth: false,
            requires_pages: true,
          },
        ],
        { connected: false, availability: 'tbd' },
      )
    })
    expect(result.current.lupaOauthAvailable).toBe(false)
    await act(async () => {
      result.current.chooseExportOption('epb')
    })
    expect(click).toHaveBeenCalled()

    act(() => {
      result.current.applyExportCatalog(
        [
          {
            type_id: 'lupa_mcp',
            label: 'Online',
            kind: 'remote',
            requires_lupa_oauth: true,
            requires_pages: true,
          },
        ],
        { connected: true, oauth_available: true, availability: 'available' },
      )
    })
    await act(async () => {
      await result.current.exportLupaOnline()
    })
    expect(result.current.mcpDone?.uploaded).toBe(3)
    click.mockRestore()
  })

  it('treats a localhost-only Lupa status as unavailable and skips the online export', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ ok: true }))
    const { result } = renderHook(() => useAlbumExport(7, false, 4), { wrapper: AppProviders })
    act(() => {
      result.current.applyExportCatalog(
        [
          {
            type_id: 'lupa_mcp',
            label: 'Online',
            kind: 'remote',
            requires_lupa_oauth: true,
            requires_pages: true,
          },
        ],
        { connected: true, oauth_available: false, availability: 'localhost_only' },
      )
    })
    expect(result.current.lupaOauthAvailable).toBe(false)
    expect(result.current.lupaLocalhostOnly).toBe(true)
    act(() => result.current.chooseExportOption('lupa_mcp'))
    expect(result.current.mcpConfirmOpen).toBe(false)
    await act(async () => {
      await result.current.exportLupaOnline()
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current.mcpDone).toBeNull()
  })
})

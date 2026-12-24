import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyAlbumPage } from '../../src/pages/album/BabyAlbumPage'
import { PublicAlbumSharePage } from '../../src/pages/PublicAlbumSharePage'
import { AlbumSharePanel } from '../../src/components/AlbumSharePanel'
import { AlbumExportMenu } from '../../src/pages/album/AlbumExportMenu'
import { AlbumExportNotices } from '../../src/pages/album/AlbumExportNotices'
import { AlbumLayoutBar } from '../../src/pages/album/AlbumLayoutBar'
import { render } from '@testing-library/react'
import { renderPage, AppProviders } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { tStub } from '../helpers/tFunction'
import { useRef } from 'react'

afterEach(() => {
  vi.unstubAllGlobals()
})

function ExportMenuProbe() {
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const exportMenuPanelRef = useRef<HTMLDivElement>(null)
  return (
    <AlbumExportMenu
      tAlbum={tStub}
      exportMenuId="export-menu"
      exportMenuRef={exportMenuRef}
      exportMenuPanelRef={exportMenuPanelRef}
      exportMenuOpen
      exportMenuPlacement={{ top: 8, left: 8, width: 240, maxHeight: 320 }}
      anyExportBusy={false}
      exportOptions={[
        {
          id: 'share',
          labelKey: 'albumShare',
          hintKey: 'albumShareHint',
          requiresPages: true,
          requiresLupaOauth: false,
        },
      ]}
      total={2}
      lupaOauthAvailable
      lupaLocalhostOnly={false}
      lupaConnected={false}
      onToggle={vi.fn()}
      onChoose={vi.fn()}
    />
  )
}

describe('album surfaces', () => {
  it('loads the private album chrome', async () => {
    stubFamilyApi()
    renderPage('/babies/7/album', '/babies/:babyId/album', <BabyAlbumPage />)
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))
    expect((await screen.findAllByText('תינוק הדגמה')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByRole('button', { name: 'Share & export' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Share & export' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByRole('group', { name: 'Page layout' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Auto' }))
  })

  it('shows a private album load error', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url === '/api/v1/babies/7') {
          return jsonResponse({ detail: 'Album missing' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/album', '/babies/:babyId/album', <BabyAlbumPage />)
    expect(await screen.findByText('Album missing')).toBeTruthy()
  })

  it('loads a public share and reports an invalid token', async () => {
    stubFamilyApi()
    const { unmount } = renderPage('/share/album/demo-share', '/share/album/:token', <PublicAlbumSharePage />, {
      withBabies: false,
    })
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
    unmount()

    stubFamilyApi({
      override: (url) => {
        if (url.startsWith('/api/v1/public/album-shares/')) {
          return jsonResponse({ detail: 'Share gone' }, { status: 404, statusText: 'Not Found' })
        }
        return undefined
      },
    })
    renderPage('/share/album/bad', '/share/album/:token', <PublicAlbumSharePage />, { withBabies: false })
    expect(await screen.findByText('This share link is invalid, expired, or revoked.')).toBeTruthy()
  })

  it('opens the share panel and lists an empty share state', async () => {
    stubFamilyApi()
    const onClose = vi.fn()
    render(
      <AppProviders>
        <AlbumSharePanel babyId={7} open onClose={onClose} />
      </AppProviders>,
    )
    expect(await screen.findByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Close/i }))
    expect(onClose).toHaveBeenCalled()
  })

  it('creates and revokes an album share link', async () => {
    const shares: Array<Record<string, unknown>> = []
    stubFamilyApi({
      override: (url, init) => {
        const method = (init?.method ?? 'GET').toUpperCase()
        if (url.includes('/album/shares') && method === 'GET') return jsonResponse(shares)
        if (url.includes('/album/shares/') && url.endsWith('/revoke') && method === 'POST') {
          shares.splice(0, shares.length)
          return jsonResponse({
            id: 9,
            baby_id: 7,
            name: 'Demo guests',
            token_prefix: 'demo',
            expires_at: null,
            revoked_at: '2026-03-02T00:00:00Z',
            created_at: '2026-03-01T00:00:00Z',
            active: false,
          })
        }
        if (url.includes('/album/shares') && method === 'POST') {
          const created = {
            id: 9,
            baby_id: 7,
            name: 'Demo guests',
            token_prefix: 'demo',
            expires_at: null,
            revoked_at: null,
            created_at: '2026-03-01T00:00:00Z',
            active: true,
            token: 'demo-share-token',
            share_path: '/share/album/demo-share-token',
          }
          shares.splice(0, shares.length, created)
          return jsonResponse(created, { status: 201 })
        }
        return undefined
      },
    })
    render(
      <AppProviders>
        <AlbumSharePanel babyId={7} open onClose={vi.fn()} />
      </AppProviders>,
    )
    expect(await screen.findByText('No share links yet')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Demo guests' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create share link' }))
    expect(await screen.findByText('Copy this link now')).toBeTruthy()
    expect(await screen.findByText('Demo guests')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0]!)
    fireEvent.click((await screen.findAllByRole('button', { name: 'Revoke' })).at(-1)!)
    expect(await screen.findByText('No share links yet')).toBeTruthy()
  })

  it('renders export notices, layout bar, and an open export menu', () => {
    render(
      <AppProviders>
        <AlbumExportNotices
          tAlbum={tStub}
          error="Album error"
          exportError="Export failed"
          exportProgress={null}
          mcpBusy
          mcpPhase="uploading"
          mcpDone={null}
        />
        <AlbumExportNotices
          tAlbum={tStub}
          error=""
          exportError=""
          exportProgress={null}
          mcpBusy={false}
          mcpPhase=""
          mcpDone={{ uploaded: 2, openUrl: 'https://example.com/album', closed: true, hint: 'Done' }}
        />
        <AlbumLayoutBar
          tAlbum={tStub}
          layoutPage={{
            type: 'milestone',
            key: 'm-21',
            number: 2,
            milestoneId: 21,
            title: 'First smile',
            achievedAt: '2026-02-10',
            ageDays: 26,
            notes: null,
            layout: 'hero',
            layoutOverridden: false,
            overflow: 0,
            media: [
              {
                kind: 'image',
                mediaId: 31,
                milestoneId: 21,
                url: '/media/demo.jpg',
                previewUrl: '/media/demo.jpg',
                contentType: 'image/jpeg',
                filename: 'demo.jpg',
                width: 100,
                height: 100,
              },
            ],
            slots: [
              {
                kind: 'image',
                mediaId: 31,
                milestoneId: 21,
                url: '/media/demo.jpg',
                previewUrl: '/media/demo.jpg',
                contentType: 'image/jpeg',
                filename: 'demo.jpg',
                width: 100,
                height: 100,
              },
            ],
          }}
          layoutBusy={false}
          onSetLayout={vi.fn()}
          onCycle={vi.fn()}
        />
        <AlbumLayoutBar
          tAlbum={tStub}
          layoutPage={{
            type: 'milestone',
            key: 'm-21',
            number: 2,
            milestoneId: 21,
            title: 'First smile',
            achievedAt: '2026-02-10',
            ageDays: 26,
            notes: null,
            layout: 'hero',
            layoutOverridden: true,
            overflow: 0,
            media: [
              {
                kind: 'image',
                mediaId: 31,
                milestoneId: 21,
                url: '/media/demo.jpg',
                previewUrl: '/media/demo.jpg',
                contentType: 'image/jpeg',
                filename: 'demo.jpg',
                width: 100,
                height: 100,
              },
            ],
            slots: [
              {
                kind: 'image',
                mediaId: 31,
                milestoneId: 21,
                url: '/media/demo.jpg',
                previewUrl: '/media/demo.jpg',
                contentType: 'image/jpeg',
                filename: 'demo.jpg',
                width: 100,
                height: 100,
              },
            ],
          }}
          layoutBusy={false}
          onSetLayout={vi.fn()}
          onCycle={vi.fn()}
        />
        <ExportMenuProbe />
      </AppProviders>,
    )
    expect(screen.getByText('Album error')).toBeTruthy()
    expect(screen.getByText('Export failed')).toBeTruthy()
    expect(screen.getByRole('menu')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: tStub('albumLayoutPrev') })[1]!)
    fireEvent.click(screen.getAllByRole('button', { name: tStub('albumLayoutNext') })[1]!)
  })

  it('keeps desktop epb export and disables Lupa online off localhost', () => {
    const onChoose = vi.fn()
    function BlockedExportMenu() {
      const exportMenuRef = useRef<HTMLDivElement>(null)
      const exportMenuPanelRef = useRef<HTMLDivElement>(null)
      return (
        <AlbumExportMenu
          tAlbum={tStub}
          exportMenuId="export-menu"
          exportMenuRef={exportMenuRef}
          exportMenuPanelRef={exportMenuPanelRef}
          exportMenuOpen
          exportMenuPlacement={{ top: 8, left: 8, width: 240, maxHeight: 320 }}
          anyExportBusy={false}
          exportOptions={[
            {
              id: 'epb',
              labelKey: 'albumExportOptionEpb',
              hintKey: 'albumExportLupaHint',
              requiresPages: true,
              requiresLupaOauth: false,
            },
            {
              id: 'lupa_mcp',
              labelKey: 'albumExportOptionOnline',
              hintKey: 'albumLupaOnlineHint',
              requiresPages: true,
              requiresLupaOauth: true,
            },
          ]}
          total={2}
          lupaOauthAvailable={false}
          lupaLocalhostOnly
          lupaConnected={false}
          onToggle={vi.fn()}
          onChoose={onChoose}
        />
      )
    }
    render(
      <AppProviders>
        <BlockedExportMenu />
      </AppProviders>,
    )
    expect(screen.getByRole('menuitem', { name: /albumExportOptionEpb/ })).toBeTruthy()
    expect(screen.getByText(/albumExportOptionOnline/)).toBeTruthy()
    expect(screen.getByText('albumLupaLocalhostOnlyHint')).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /albumExportOptionOnline/ })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: /albumExportOptionEpb/ }))
    expect(onChoose).toHaveBeenCalledWith('epb')
  })
})

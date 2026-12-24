import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AppLayout } from '../../src/components/AppLayout'
import { BabySwitcher } from '../../src/components/BabySwitcher'
import { AlbumLanguageControl } from '../../src/components/AlbumLanguageControl'
import { AlbumLocaleProvider, useAlbumLocale } from '../../src/components/AlbumLocaleContext'
import { AlbumBookControls } from '../../src/components/album-book/AlbumBookControls'
import { AlbumMediaViewer } from '../../src/components/AlbumMediaViewer'
import { AuthProvider } from '../../src/auth'
import { BabiesProvider } from '../../src/babies'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser, demoBaby, siblingBaby } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

function SettingsProbe() {
  const { pathname, hash } = useLocation()
  return <p>{`Settings at ${pathname}${hash}`}</p>
}

function LocaleProbe() {
  const { lang, dir } = useAlbumLocale()
  return (
    <p>
      {lang}:{dir}
    </p>
  )
}

describe('app layout and album chrome', () => {
  it('renders signed-in navigation around the selected baby', async () => {
    stubFamilyApi({ babies: [demoBaby] })
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <BabiesProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<p>Home body</p>} />
              </Route>
            </Routes>
          </BabiesProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Home body')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toBeTruthy()
    expect((await screen.findAllByText('Demo Baby')).length).toBeGreaterThan(0)
    expect(screen.getByText('Parent One')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Activities' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Memories' }).length).toBeGreaterThan(0)
    expect(
      screen.getAllByRole('link', { name: 'Growth' }).every((link) => link.getAttribute('href') === '/babies/7'),
    ).toBe(true)
    expect(screen.queryByRole('link', { name: 'Music' })).toBeNull()
  })

  it('marks Memories current on the memories hub and album', async () => {
    stubFamilyApi({ babies: [demoBaby] })
    const memories = render(
      <MemoryRouter initialEntries={['/babies/7/memories']}>
        <AuthProvider>
          <BabiesProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/babies/:babyId/memories" element={<p>Memories body</p>} />
              </Route>
            </Routes>
          </BabiesProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Memories body')).toBeTruthy()
    const memoriesLinks = await screen.findAllByRole('link', { name: 'Memories' })
    expect(memoriesLinks.some((link) => link.getAttribute('aria-current') === 'page')).toBe(true)
    expect(
      screen.getAllByRole('link', { name: 'Growth' }).every((link) => !link.getAttribute('aria-current')),
    ).toBe(true)
    memories.unmount()

    render(
      <MemoryRouter initialEntries={['/babies/7/album']}>
        <AuthProvider>
          <BabiesProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/babies/:babyId/album" element={<p>Album body</p>} />
              </Route>
            </Routes>
          </BabiesProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Album body')).toBeTruthy()
    expect(
      (await screen.findAllByRole('link', { name: 'Memories' })).some(
        (link) => link.getAttribute('aria-current') === 'page',
      ),
    ).toBe(true)
  })

  it('shows the Admin tab only to app admins and routes it to the console', async () => {
    stubFamilyApi({ user: adminUser, babies: [demoBaby] })
    const admin = render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <BabiesProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<p>Home body</p>} />
                <Route path="/admin" element={<p>Admin body</p>} />
              </Route>
            </Routes>
          </BabiesProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    const adminLinks = await screen.findAllByRole('link', { name: 'Admin' })
    expect(adminLinks.every((link) => link.getAttribute('href') === '/admin')).toBe(true)
    fireEvent.click(adminLinks[0]!)
    expect(await screen.findByText('Admin body')).toBeTruthy()
    expect(
      screen.getAllByRole('link', { name: 'Admin' }).every((link) => link.getAttribute('aria-current') === 'page'),
    ).toBe(true)
    expect(
      screen.getAllByRole('link', { name: 'Settings' }).every((link) => !link.getAttribute('aria-current')),
    ).toBe(true)
    admin.unmount()

    stubFamilyApi({ babies: [demoBaby] })
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <BabiesProvider>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<p>Home body</p>} />
              </Route>
            </Routes>
          </BabiesProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Parent One')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Settings' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
  })

  it('switches babies and retargets baby routes', async () => {
    stubFamilyApi({ babies: [demoBaby, siblingBaby] })
    render(
      <MemoryRouter initialEntries={['/babies/7/log']}>
        <BabiesProvider>
          <Routes>
            <Route path="/babies/:babyId/log" element={<BabySwitcher />} />
          </Routes>
        </BabiesProvider>
      </MemoryRouter>,
    )
    const select = await screen.findByRole('button', { name: 'Baby menu' })
    fireEvent.click(select)
    fireEvent.click(screen.getAllByRole('option')[1]!)
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Baby menu' }))
    expect(screen.getAllByRole('option')[1]).toHaveProperty('ariaSelected', 'true')
  })

  it('offers Add baby in the baby menu, also with a single baby, and opens the Settings form', async () => {
    stubFamilyApi({ babies: [demoBaby] })
    render(
      <MemoryRouter initialEntries={['/']}>
        <BabiesProvider>
          <Routes>
            <Route path="/" element={<BabySwitcher />} />
            <Route path="/settings" element={<SettingsProbe />} />
          </Routes>
        </BabiesProvider>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Baby menu' }))
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(2)
    fireEvent.click(screen.getByRole('option', { name: 'Add baby' }))
    expect(await screen.findByText('Settings at /settings#add-baby')).toBeTruthy()
  })

  it('keeps the activities hub when switching babies', async () => {
    stubFamilyApi({ babies: [demoBaby, siblingBaby] })
    render(
      <MemoryRouter initialEntries={['/activities']}>
        <BabiesProvider>
          <Routes>
            <Route path="/activities" element={<BabySwitcher />} />
            <Route path="/babies/:babyId" element={<p>Baby route</p>} />
          </Routes>
        </BabiesProvider>
      </MemoryRouter>,
    )
    const select = await screen.findByRole('button', { name: 'Baby menu' })
    fireEvent.click(select)
    fireEvent.click(screen.getAllByRole('option')[1]!)
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(screen.queryByText('Baby route')).toBeNull()
  })

  it('controls album language, pages, and media viewer', () => {
    const onLang = vi.fn()
    const onNext = vi.fn()
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <AlbumLocaleProvider lang="en">
          <LocaleProbe />
          <AlbumLanguageControl value="en" onChange={onLang} />
          <AlbumBookControls
            indicator="1 / 2"
            prevLabel="Previous page"
            nextLabel="Next page"
            prevDisabled
            nextDisabled={false}
            onPrev={vi.fn()}
            onNext={onNext}
          />
        </AlbumLocaleProvider>
        <AlbumMediaViewer
          items={[
            {
              slot: {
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
              title: 'First smile',
              pageIndex: 1,
            },
          ]}
          index={0}
          onIndexChange={vi.fn()}
          onClose={onClose}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('en:ltr')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))
    expect(onLang).toHaveBeenCalledWith('he')
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onNext).toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})

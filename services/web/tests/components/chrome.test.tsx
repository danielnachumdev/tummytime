import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../../src/i18n'
import { AppVersion, useAppVersion } from '../../src/components/AppVersion'
import { AuthShell } from '../../src/components/AuthShell'
import { BabyAvatar } from '../../src/components/BabyAvatar'
import { Brand, Logo } from '../../src/components/Brand'
import { ConfirmDialog } from '../../src/components/ConfirmDialog'
import { CopyField } from '../../src/components/CopyField'
import { Disclosure, DisclosureLink } from '../../src/components/Disclosure'
import { LanguageToggle } from '../../src/components/LanguageToggle'
import { PageHeader } from '../../src/components/PageHeader'
import { ToastProvider, useToast } from '../../src/components/Toast'
import { TummytimeTimerBanner } from '../../src/components/TummytimeTimerBanner'
import { AppProviders } from '../helpers/render'

afterEach(async () => {
  await i18n.changeLanguage('en')
  vi.unstubAllGlobals()
})

function ToastButton() {
  const toast = useToast()
  return (
    <button type="button" onClick={() => toast({ message: 'Saved demo', actionLabel: 'Undo', onAction: vi.fn() })}>
      Toast
    </button>
  )
}

function VersionProbe() {
  const info = useAppVersion()
  return <AppVersion info={info} />
}

function CompactVersionProbe() {
  const info = useAppVersion()
  return <AppVersion compact info={info} />
}

describe('page chrome', () => {
  it('sets a titled header with back, subtitle, and actions', () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="Demo album"
          eyebrow="Album"
          subtitle="Demo Baby"
          leading={<span>avatar</span>}
          backTo="/babies/7"
          actions={<button type="button">Export</button>}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Demo album' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/babies/7')
    expect(document.title).toBe('Demo album · Tummytime')
  })

  it('renders auth shell, brand variants, and avatars', () => {
    render(
      <MemoryRouter>
        <AuthShell title="Welcome back" subtitle="Log in" footer={<span>Invite only</span>}>
          <p>Form</p>
        </AuthShell>
        <Brand />
        <Logo />
        <BabyAvatar name="Demo Baby" sex="female" />
        <BabyAvatar name="Sibling Baby" sex="male" size="sm" />
        <BabyAvatar name="" sex="other" avatarUrl="/demo.jpg" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Tummytime' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: 'Avatar for Demo Baby' })).toBeTruthy()
    expect(document.querySelector('img[src="/demo.jpg"]')).toBeTruthy()
  })

  it('toggles language and disclosure panels', async () => {
    const onOpen = vi.fn()
    const { rerender } = render(
      <AppProviders>
        <LanguageToggle />
        <Disclosure label="Add baby" meta="optional">
          <p>Form body</p>
        </Disclosure>
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Add baby/ }))
    expect(screen.getByText('Form body')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'עברית' }))
    await waitFor(() => expect(i18n.language).toBe('he'))
    rerender(
      <AppProviders>
        <Disclosure label="Controlled" open onOpenChange={onOpen}>
          <p>Always open</p>
        </Disclosure>
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Controlled' }))
    expect(onOpen).toHaveBeenCalledWith(false)
  })

  it('renders a disclosure-styled navigation row', () => {
    render(
      <AppProviders>
        <DisclosureLink to="/tokens" icon="key" label="API tokens" meta="Demo hint" />
      </AppProviders>,
    )
    const link = screen.getByRole('link', { name: /API tokens/ })
    expect(link.getAttribute('href')).toBe('/tokens')
    expect(link.classList.contains('disclosure')).toBe(true)
    expect(link.querySelector('.disclosure-chevron.flip-rtl')).toBeTruthy()
    expect(screen.getByText('Demo hint')).toBeTruthy()
  })

  it('confirms or cancels a dialog and copies a secret', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(
      <AppProviders>
        <ConfirmDialog
          open
          title="Delete demo"
          message="This cannot be undone."
          danger
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
        <CopyField value="tt_demo_secret" label="Token" copiedMessage="Copied">
          <button type="button">Dismiss</button>
        </CopyField>
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('tt_demo_secret'))
    expect(await screen.findByText('Copied')).toBeTruthy()
  })

  it('shows a toast with an action and a running timer banner', () => {
    const onStop = vi.fn()
    render(
      <ToastProvider>
        <ToastButton />
        <TummytimeTimerBanner
          timer={{
            baby_id: 7,
            started_at: '2026-03-15T10:00:00Z',
            started_by_user_id: 1,
            started_by_display_name: 'Parent One',
            notes: null,
          }}
          elapsedSeconds={75}
          onStop={onStop}
        />
      </ToastProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Toast' }))
    expect(screen.getByText('Saved demo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.click(screen.getByRole('button', { name: /Stop/i }))
    expect(onStop).toHaveBeenCalled()
  })

  it('shows the running version beside the brand and an update banner only when needed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: '0.1.15',
            latest_version: '0.2.0',
            update_available: true,
            release_url: 'https://example.com/release',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    render(
      <MemoryRouter>
        <Brand />
        <VersionProbe />
        <CompactVersionProbe />
        <AppVersion
          compact
          info={{
            version: '0.1.15',
            latest_version: '0.2.0',
            update_available: true,
            release_url: 'https://example.com/release',
          }}
        />
        <AppVersion
          info={{
            version: '0.1.15',
            latest_version: null,
            update_available: false,
            release_url: null,
          }}
        />
        <AppVersion info={null} />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Update available')).toBeTruthy()
    expect(screen.getByText('v0.1.15 → v0.2.0')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Release notes' })).toBeTruthy()
    expect(screen.getAllByText('v0.1.15').length).toBeGreaterThan(1)
    expect(screen.getByRole('link', { name: 'Tummytime' })).toBeTruthy()
  })

  it('shows update copy when a newer release has no notes URL', () => {
    render(
      <AppVersion
        info={{
          version: '0.1.15',
          latest_version: '0.2.0',
          update_available: true,
          release_url: null,
        }}
      />,
    )
    expect(screen.getByText('Update available')).toBeTruthy()
    expect(screen.getByTitle('Update available: v0.2.0')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Release notes' })).toBeNull()
  })

  it('hides the settings update banner when the running version is current', () => {
    const { container } = render(
      <AppVersion
        info={{
          version: '0.1.15',
          latest_version: '0.1.15',
          update_available: false,
          release_url: null,
        }}
      />,
    )
    expect(container.querySelector('.app-version--banner')).toBeNull()
  })
})

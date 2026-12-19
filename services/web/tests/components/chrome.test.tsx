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
import { Disclosure } from '../../src/components/Disclosure'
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

  it('renders current and upgrade version labels', async () => {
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
      <>
        <VersionProbe />
        <AppVersion
          compact
          info={{
            version: '0.1.15',
            latest_version: null,
            update_available: false,
            release_url: null,
          }}
        />
        <AppVersion info={null} />
      </>,
    )
    expect(await screen.findByText('0.2.0', { exact: false })).toBeTruthy()
    expect(screen.getByText('v0.1.15')).toBeTruthy()
  })
})

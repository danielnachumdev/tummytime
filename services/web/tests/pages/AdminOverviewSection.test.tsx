import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser, demoAdminUsage } from '../helpers/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
})

function usageCalls(fetchMock: ReturnType<typeof stubFamilyApi>): string[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes('/admin/usage'))
}

describe('admin Overview tab', () => {
  it('shows the privacy note, totals, mixes, and the daily chart', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    const section = (await screen.findByRole('heading', { name: 'Usage overview' })).closest(
      'section',
    ) as HTMLElement
    expect(within(section).getByText(/Totals only/)).toBeTruthy()
    const families = await within(section).findByText('Active families')
    expect(families.closest('.stat')?.textContent).toContain('3')
    expect(families.closest('.stat')?.textContent).toContain('75% of families')
    expect(within(section).getByText('6 enabled · 1 disabled')).toBeTruthy()
    expect(within(section).getByText('Waitlisted')).toBeTruthy()
    expect(within(section).getByText('Pee')).toBeTruthy()
    expect(within(section).getByText('Timer')).toBeTruthy()
    expect(within(section).getByText('5.2 MB')).toBeTruthy()
    const chart = within(section).getByRole('img', { name: 'Care events per day' })
    expect(within(section).getByRole('table', { name: 'Care events per day' }).querySelectorAll('tbody tr')).toHaveLength(30)
    expect(chart).toBeTruthy()
    expect(within(section).getByText(/^Updated Mar 31, 2026/)).toBeTruthy()
  })

  it('keeps the empty chart state when the window has no care events', async () => {
    stubFamilyApi({
      user: adminUser,
      override: (url) => {
        if (!url.startsWith('/api/v1/admin/usage')) return undefined
        const days = Number(new URL(url, 'http://localhost').searchParams.get('days') ?? 30)
        const usage = demoAdminUsage(days)
        return jsonResponse({
          ...usage,
          care_events_in_window: 0,
          care_events_by_day: usage.care_events_by_day.map((row) => ({ ...row, count: 0 })),
        })
      },
    })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('No care events in this window.')).toBeTruthy()
    expect(screen.queryByRole('img', { name: 'Care events per day' })).toBeNull()
  })

  it('groups the counts into cards with tone-colored bars and mixes', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    const activity = (await screen.findByRole('heading', { name: 'Activity in this window' })).closest(
      'section',
    ) as HTMLElement
    const pee = within(activity).getByText('Pee').closest('.admin-usage-bar') as HTMLElement
    expect(pee.dataset.tone).toBe('pee')
    expect(pee.textContent).toContain('30')
    expect(within(activity).getByText('about 2 a day')).toBeTruthy()

    const access = screen.getByRole('heading', { name: 'Invites and requests' }).closest(
      'section',
    ) as HTMLElement
    expect(
      within(access).getByRole('img', { name: 'Pending: 0, Approved: 3, Rejected: 1, Waitlisted: 2' })
        .querySelectorAll('.admin-usage-mix-slice'),
    ).toHaveLength(3)

    const adoption = screen.getByRole('heading', { name: 'Feature adoption' }).closest(
      'section',
    ) as HTMLElement
    const onboarded = within(adoption).getByText('Finished setup').closest('.admin-usage-bar')
    expect(onboarded?.textContent).toContain('75%')
  })

  it('drops the per-day dots on the 90 day window', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    await screen.findByText('Active families')
    fireEvent.click(screen.getByRole('radio', { name: '90 days' }))
    await waitFor(() =>
      expect(
        screen.getByRole('table', { name: 'Care events per day' }).querySelectorAll('tbody tr'),
      ).toHaveLength(90),
    )
    expect(
      screen.getByRole('img', { name: 'Care events per day' }).querySelectorAll('.admin-usage-trend-point'),
    ).toHaveLength(0)
  })

  it('reloads the counts when the window changes', async () => {
    const fetchMock = stubFamilyApi({ user: adminUser })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    await screen.findByText('Active families')
    expect(usageCalls(fetchMock).at(-1)).toContain('days=30')

    fireEvent.click(screen.getByRole('radio', { name: '7 days' }))
    await waitFor(() => expect(usageCalls(fetchMock).at(-1)).toContain('days=7'))
    await waitFor(() =>
      expect(
        screen.getByRole('table', { name: 'Care events per day' }).querySelectorAll('tbody tr'),
      ).toHaveLength(7),
    )

    fireEvent.click(screen.getByRole('radio', { name: '90 days' }))
    await waitFor(() => expect(usageCalls(fetchMock).at(-1)).toContain('days=90'))
    expect(screen.getByRole('radio', { name: '90 days' }).getAttribute('aria-checked')).toBe('true')
  })

  it('opens Overview by default when no beta request is pending', async () => {
    stubFamilyApi({ user: adminUser })
    renderPage('/admin', '/admin', <AdminAccessPage />)
    expect(await screen.findByRole('heading', { name: 'Usage overview' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Overview' }).getAttribute('aria-checked')).toBe(
      'true',
    )
  })

  it('reports a failed load', async () => {
    stubFamilyApi({
      user: adminUser,
      override: (url) =>
        url.startsWith('/api/v1/admin/usage')
          ? jsonResponse({ detail: 'Usage unavailable' }, { status: 500 })
          : undefined,
    })
    renderPage('/admin?tab=overview', '/admin', <AdminAccessPage />)
    expect(await screen.findByText('Usage unavailable')).toBeTruthy()
  })
})

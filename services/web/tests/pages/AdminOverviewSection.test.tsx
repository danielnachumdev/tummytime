import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminAccessPage } from '../../src/pages/AdminAccessPage'
import { renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { adminUser } from '../helpers/fixtures'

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
    expect(chart.querySelectorAll('.admin-usage-daily-bar')).toHaveLength(30)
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
        screen.getByRole('img', { name: 'Care events per day' }).querySelectorAll(
          '.admin-usage-daily-bar',
        ),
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

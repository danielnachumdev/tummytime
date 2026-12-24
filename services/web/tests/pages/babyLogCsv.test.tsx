import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BabyLogPage } from '../../src/pages/log/BabyLogPage'
import { renderPage } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BabyLogPage CSV and custom time', () => {
  it('exports a CSV backup', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: /Backup & import/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(await screen.findByText('CSV downloaded')).toBeTruthy()
  })

  it('imports a CSV file', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('heading', { name: 'Log' })
    fireEvent.click(screen.getByRole('button', { name: /Backup & import/ }))
    const file = new File(['id,kind\n'], 'demo-care.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [file] } })
    expect((await screen.findAllByText(/Import finished: 1 created/)).length).toBeGreaterThan(0)
  })

  it('opens custom time and edits a diary event', async () => {
    stubFamilyApi()
    renderPage('/babies/7/log', '/babies/:babyId/log', <BabyLogPage />)
    await screen.findByRole('button', { name: /^Pee,/ })
    fireEvent.click(screen.getByRole('button', { name: 'Custom time' }))
    expect(screen.getByLabelText('Date & time')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Pee,/ }))
    expect(await screen.findByText('Parent One')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Notes')).toHaveProperty('value', 'Demo note')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByLabelText('Notes')).toBeNull())
  })
})

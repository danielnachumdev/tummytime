import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddBabyForm } from '../../src/components/AddBabyForm'
import { MeasurementForm } from '../../src/pages/baby-detail/MeasurementForm'
import { BabyRoutinePage } from '../../src/pages/BabyRoutinePage'
import { CareCsvSection } from '../../src/pages/log/CareCsvSection'
import { AppProviders, renderPage } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { chooseSelectOption } from '../helpers/select'
import { useRef } from 'react'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('thin SPA surfaces', () => {
  it('submits optional birth stats and reports a create error', async () => {
    const onCreated = vi.fn()
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/babies' && (init?.method ?? 'GET') === 'POST') {
          return jsonResponse({ detail: 'Name taken' }, { status: 400, statusText: 'Bad Request' })
        }
        return undefined
      },
    })
    render(
      <AppProviders>
        <AddBabyForm onCreated={onCreated} />
      </AppProviders>,
    )
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    chooseSelectOption('Sex (optional)', 'Female')
    fireEvent.click(screen.getByRole('button', { name: /Add birth details/ }))
    fireEvent.change(screen.getByLabelText('Birth weight (kg) (optional)'), { target: { value: '3.2' } })
    fireEvent.change(screen.getByLabelText('Birth length (cm) (optional)'), { target: { value: '50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(await screen.findByText('Name taken')).toBeTruthy()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('edits every measurement field and cancels', () => {
    const onCancel = vi.fn()
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    render(
      <MeasurementForm
        weight="4.1"
        height="54"
        head="41.8"
        notes="Demo visit"
        recordedDate="2026-02-20"
        recordedTime="09:00"
        saving={false}
        submitLabel="Save"
        submitIcon="check"
        formClassName="form"
        onWeight={vi.fn()}
        onHeight={vi.fn()}
        onHead={vi.fn()}
        onNotes={vi.fn()}
        onRecordedDate={vi.fn()}
        onRecordedTime={vi.fn()}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    )
    fireEvent.change(screen.getByLabelText('Weight (kg)'), { target: { value: '4.2' } })
    fireEvent.change(screen.getByLabelText('Height (cm)'), { target: { value: '55' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-02-21' } })
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '10:00' } })
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Updated' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onSubmit).toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows routine empty and load-error states', async () => {
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/routine/today')) {
          return jsonResponse({
            baby_id: 7,
            baby_name: 'Demo Baby',
            age_days: 40,
            age_band: '0_3',
            local_date: '2026-03-15',
            checked_count: 0,
            total_count: 0,
            items: [],
          })
        }
        return undefined
      },
    })
    const { unmount } = renderPage('/babies/7/routine', '/babies/:babyId/routine', <BabyRoutinePage />)
    expect(await screen.findByText('No items for this age yet')).toBeTruthy()
    unmount()
    stubFamilyApi({
      override: (url) => {
        if (url.includes('/routine/today')) {
          return jsonResponse({ detail: 'Routine down' }, { status: 500, statusText: 'Error' })
        }
        return undefined
      },
    })
    renderPage('/babies/7/routine', '/babies/:babyId/routine', <BabyRoutinePage />)
    expect(await screen.findByText('Routine down')).toBeTruthy()
  })

  it('shows CSV import errors from a previous upload', () => {
    function Probe() {
      const fileInputRef = useRef<HTMLInputElement>(null)
      return (
        <CareCsvSection
          csvBusy="import"
          importResult={{ created: 0, skipped: 1, errors: ['row 2: demo'] }}
          fileInputRef={fileInputRef}
          transfer={null}
          onExport={vi.fn()}
          onImportFile={vi.fn()}
        />
      )
    }
    render(<Probe />)
    expect(screen.getByText('row 2: demo')).toBeTruthy()
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AddBabyForm } from '../../src/components/AddBabyForm'
import { CareActivityChart } from '../../src/components/CareActivityChart'
import { CareDayTimeline } from '../../src/components/CareDayTimeline'
import { DiaryTimeline } from '../../src/components/DiaryTimeline'
import { QuickLogButtons } from '../../src/components/QuickLogButtons'
import { AppProviders } from '../helpers/render'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoEvent, emptyStats } from '../helpers/fixtures'
import { QUICK_LOG_KINDS } from '../../src/lib/careKinds'
import { afterEach } from 'vitest'
import { jsonResponse } from '../helpers/fetchMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('care widgets', () => {
  it('logs a care kind and shows counts', () => {
    const onLog = vi.fn()
    render(
      <QuickLogButtons
        stats={{
          ...emptyStats,
          counts: { pee: 2 },
          hours_since: { pee: 1.5 },
        }}
        kinds={QUICK_LOG_KINDS}
        onLog={onLog}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Pee/ }))
    expect(onLog).toHaveBeenCalledWith('pee')
  })

  it('disables tiles while a tummy timer runs', () => {
    render(
      <QuickLogButtons
        kinds={QUICK_LOG_KINDS}
        tummytimeElapsedSeconds={12}
        onLog={vi.fn()}
        showCounts={false}
      />,
    )
    expect(screen.getByRole('button', { name: /Tummy time/ })).toHaveProperty('disabled', true)
  })

  it('shows empty chart and day timeline states', () => {
    render(
      <>
        <CareActivityChart events={[]} window="today" />
        <CareDayTimeline events={[]} window="7d" />
      </>,
    )
    expect(screen.getByText('No chart data yet')).toBeTruthy()
    expect(screen.getByText('No timeline marks yet')).toBeTruthy()
  })

  it('edits a diary event and supports empty history', async () => {
    const onSave = vi.fn(async () => {})
    const onDelete = vi.fn()
    const { rerender } = render(
      <DiaryTimeline events={[]} onDelete={onDelete} onSave={onSave} />,
    )
    expect(screen.getByText('Nothing logged yet')).toBeTruthy()
    rerender(<DiaryTimeline events={[demoEvent]} onDelete={onDelete} onSave={onSave} />)
    fireEvent.click(screen.getByRole('button', { name: /Edit/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalled()
  })

  it('creates a demo baby from the add form', async () => {
    const onCreated = vi.fn()
    stubFamilyApi({
      override: (url, init) => {
        if (url === '/api/v1/babies' && init?.method === 'POST') return jsonResponse({ id: 7, name: 'Demo Baby' })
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
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    await screen.findByLabelText('English name')
    expect(onCreated).toHaveBeenCalled()
  })
})

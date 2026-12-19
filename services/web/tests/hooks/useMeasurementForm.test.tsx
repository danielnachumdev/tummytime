import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FormEvent } from 'react'
import type { Measurement } from '../../src/api'
import { useMeasurementForm } from '../../src/hooks/useMeasurementForm'
import { AppProviders } from '../helpers/render'
import { jsonResponse, stubFetch } from '../helpers/fetchMock'

const row: Measurement = {
  id: 4,
  baby_id: 7,
  recorded_at: '2026-03-15T12:00:00Z',
  weight_kg: 6.2,
  height_cm: 63,
  notes: 'demo',
  weight_percentile: 40,
  height_percentile: 50,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useMeasurementForm', () => {
  it('opens, saves, edits, and deletes a measurement', async () => {
    const load = vi.fn(async () => {})
    const confirm = vi.fn(async () => true)
    stubFetch((_url, init) => {
      if (init?.method === 'DELETE') return jsonResponse({ status: 'deleted' })
      return jsonResponse(row)
    })
    const { result } = renderHook(() => useMeasurementForm(7, load, confirm, vi.fn()), {
      wrapper: AppProviders,
    })

    act(() => result.current.openAdd())
    expect(result.current.measureFormOpen).toBe(true)
    act(() => {
      result.current.setWeight('6.2')
      result.current.setHeight('63')
    })
    await act(async () => {
      await result.current.onMeasure({ preventDefault() {} } as FormEvent)
    })
    expect(load).toHaveBeenCalled()
    expect(result.current.measureFormOpen).toBe(false)

    act(() => result.current.startEdit(row))
    expect(result.current.editingId).toBe(4)
    expect(result.current.recordedTime).toBe('')
    await act(async () => {
      await result.current.onMeasure({ preventDefault() {} } as FormEvent)
    })
    expect(load).toHaveBeenCalledTimes(2)

    await act(async () => {
      await result.current.removeMeasurement(row)
    })
    expect(confirm).toHaveBeenCalled()
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('skips save when weight and height are empty', async () => {
    const load = vi.fn(async () => {})
    const { result } = renderHook(() => useMeasurementForm(7, load, async () => true, vi.fn()), {
      wrapper: AppProviders,
    })
    await act(async () => {
      await result.current.onMeasure({ preventDefault() {} } as FormEvent)
    })
    expect(load).not.toHaveBeenCalled()
  })
})

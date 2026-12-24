import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { AddBabyForm } from '../../src/components/AddBabyForm'
import { AppProviders } from '../helpers/render'
import { jsonResponse } from '../helpers/fetchMock'
import { stubFamilyApi } from '../helpers/apiRouter'
import { demoBaby } from '../helpers/fixtures'
import { chooseSelectOption } from '../helpers/select'

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderForm(onCreated = vi.fn()) {
  const posts: unknown[] = []
  stubFamilyApi({
    override: (url, init) => {
      if (url === '/api/v1/babies' && init?.method === 'POST') {
        posts.push(JSON.parse(String(init.body)))
        return jsonResponse({ ...demoBaby, id: 99 })
      }
      return undefined
    },
  })
  render(
    <AppProviders>
      <AddBabyForm onCreated={onCreated} />
    </AppProviders>,
  )
  return { posts, onCreated }
}

describe('AddBabyForm', () => {
  it('marks the name group and birth date required and the rest optional', () => {
    renderForm()
    const legend = screen.getByText('Baby name')
    expect(legend.tagName).toBe('LEGEND')
    expect(legend.className).toContain('field-label--required')
    expect(screen.getByText('English or Hebrew — one name is enough.')).toBeTruthy()
    expect(screen.getByLabelText('Birth date').getAttribute('aria-required')).toBe('true')
    expect(screen.getByText('Profile photo').textContent).toBe('Profile photo (optional)')
    expect(screen.getByRole('combobox', { name: 'Sex (optional)' }).textContent).toContain('Not set')
    chooseSelectOption('Sex (optional)', 'Female')
    expect(screen.getByRole('combobox', { name: 'Sex (optional)' }).textContent).toContain('Female')
  })

  it('keeps birth details collapsed until expanded', () => {
    renderForm()
    const toggle = screen.getByRole('button', { name: /Add birth details \(optional\)/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByLabelText('Birth weight (kg) (optional)')).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByLabelText('Birth weight (kg) (optional)')).toBeTruthy()
    expect(screen.getByLabelText('Birth length (cm) (optional)')).toBeTruthy()
    expect(screen.getByLabelText('Birth head circumference (cm) (optional)')).toBeTruthy()
  })

  it('shows inline errors and focuses the first invalid field on an empty submit', () => {
    const { posts } = renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    const nameEn = screen.getByLabelText('English name')
    const birthDate = screen.getByLabelText('Birth date')
    expect(screen.getByText('Enter an English or Hebrew name.')).toBeTruthy()
    expect(screen.getByText('Enter the birth date.')).toBeTruthy()
    expect(nameEn.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('Hebrew name').getAttribute('aria-invalid')).toBe('true')
    expect(birthDate.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(nameEn)
    expect(posts).toEqual([])

    fireEvent.change(screen.getByLabelText('Hebrew name'), { target: { value: 'תינוק' } })
    expect(screen.queryByText('Enter an English or Hebrew name.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(document.activeElement).toBe(birthDate)

    fireEvent.change(birthDate, { target: { value: '2999-01-01' } })
    expect(screen.queryByText('Enter the birth date.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    expect(screen.getByText("Birth date can't be in the future.")).toBeTruthy()
    expect(posts).toEqual([])
  })

  it('submits the same payload as before', async () => {
    const { posts, onCreated } = renderForm()
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    chooseSelectOption('Sex (optional)', 'Male')
    fireEvent.click(screen.getByRole('button', { name: /Add birth details/ }))
    fireEvent.change(screen.getByLabelText('Birth weight (kg) (optional)'), { target: { value: '3.2' } })
    fireEvent.change(screen.getByLabelText('Birth length (cm) (optional)'), { target: { value: '50' } })
    fireEvent.change(screen.getByLabelText('Birth head circumference (cm) (optional)'), {
      target: { value: '34.5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(posts).toEqual([
      {
        name: 'Demo Baby',
        name_en: 'Demo Baby',
        name_he: null,
        birth_date: '2026-01-15',
        sex: 'male',
        birth_weight_kg: 3.2,
        birth_height_cm: 50,
        birth_head_cm: 34.5,
      },
    ])
  })

  it('submits without birth head circumference', async () => {
    const { posts, onCreated } = renderForm()
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(posts).toEqual([
      expect.objectContaining({
        birth_weight_kg: null,
        birth_height_cm: null,
        birth_head_cm: null,
      }),
    ])
  })

  it('keeps birth measurements unsigned and never sends a negative', async () => {
    const { posts, onCreated } = renderForm()
    fireEvent.change(screen.getByLabelText('English name'), { target: { value: 'Demo Baby' } })
    fireEvent.change(screen.getByLabelText('Birth date'), { target: { value: '2026-01-15' } })
    fireEvent.click(screen.getByRole('button', { name: /Add birth details/ }))
    const weight = screen.getByLabelText('Birth weight (kg) (optional)') as HTMLInputElement
    const length = screen.getByLabelText('Birth length (cm) (optional)') as HTMLInputElement
    const head = screen.getByLabelText('Birth head circumference (cm) (optional)') as HTMLInputElement
    expect(weight.min).toBe('0')
    expect(weight.inputMode).toBe('decimal')
    expect(head.min).toBe('0')
    expect(head.step).toBe('0.1')
    expect(head.inputMode).toBe('decimal')

    expect(fireEvent.keyDown(weight, { key: '-' })).toBe(false)
    expect(fireEvent.keyDown(weight, { key: 'e' })).toBe(false)
    expect(fireEvent.keyDown(weight, { key: '3' })).toBe(true)
    expect(fireEvent.keyDown(head, { key: '-' })).toBe(false)
    expect(fireEvent.keyDown(head, { key: '+' })).toBe(false)

    fireEvent.change(weight, { target: { value: '-3' } })
    expect(weight.value).toBe('3')
    fireEvent.change(length, { target: { value: '0' } })
    expect(length.value).toBe('0')
    fireEvent.change(head, { target: { value: '-34.5' } })
    expect(head.value).toBe('34.5')
    fireEvent.change(head, { target: { value: '0' } })
    expect(head.value).toBe('0')

    fireEvent.click(screen.getByRole('button', { name: 'Add baby' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    expect(posts).toEqual([
      expect.objectContaining({ birth_weight_kg: 3, birth_height_cm: null, birth_head_cm: null }),
    ])
  })

  it('renders Hebrew markers', async () => {
    await i18n.changeLanguage('he')
    try {
      renderForm()
      expect(screen.getByText('שם').tagName).toBe('LEGEND')
      expect(screen.getByRole('combobox', { name: 'מין (רשות)' }).textContent).toContain('לא צוין')
      expect(screen.getByRole('button', { name: /הוספת פרטי לידה \(רשות\)/ })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /הוספת פרטי לידה \(רשות\)/ }))
      expect(screen.getByLabelText('היקף ראש בלידה (ס״מ) (רשות)')).toBeTruthy()
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})

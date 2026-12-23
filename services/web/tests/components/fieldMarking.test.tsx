import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import i18n from '../../src/i18n'
import {
  AllRequiredFields,
  FieldLabel,
  SelectField,
  TextAreaField,
  TextField,
} from '../../src/components/Field'

describe('field required / optional marking', () => {
  it('appends a muted (optional) after the label', () => {
    render(<TextField label="Invitee email" optional />)
    const input = screen.getByLabelText('Invitee email (optional)')
    expect(input.getAttribute('aria-required')).toBeNull()
    const marker = screen.getByText('(optional)')
    expect(marker.className).toBe('field-optional')
    expect(marker.closest('label')?.className).toBe('field-label')
  })

  it('uses the Hebrew optional marker', async () => {
    await i18n.changeLanguage('he')
    try {
      render(<TextAreaField label="הערה" optional />)
      expect(screen.getByLabelText('הערה (רשות)').tagName).toBe('TEXTAREA')
    } finally {
      await i18n.changeLanguage('en')
    }
  })

  it('marks required fields with a decorative asterisk and aria-required', () => {
    render(
      <>
        <TextField label="Birth date" required />
        <SelectField label="Role" required>
          <option value="parent">Parent</option>
        </SelectField>
        <TextAreaField label="Story" required />
      </>,
    )
    const input = screen.getByLabelText('Birth date')
    expect(input.getAttribute('aria-required')).toBe('true')
    expect((input as HTMLInputElement).required).toBe(true)
    expect(document.querySelector(`label[for="${input.id}"]`)?.className).toBe(
      'field-label field-label--required',
    )
    expect(screen.getByRole('combobox', { name: 'Role' }).getAttribute('aria-required')).toBe('true')
    expect(screen.getByLabelText('Story').getAttribute('aria-required')).toBe('true')
  })

  it('drops the asterisk but keeps aria-required inside an all-required form', () => {
    render(
      <AllRequiredFields>
        <TextField label="Email" required />
        <SelectField label="Role" required>
          <option value="parent">Parent</option>
        </SelectField>
      </AllRequiredFields>,
    )
    const input = screen.getByLabelText('Email')
    expect(input.getAttribute('aria-required')).toBe('true')
    expect(document.querySelector(`label[for="${input.id}"]`)?.className).toBe('field-label')
    expect(screen.getByRole('combobox', { name: 'Role' }).getAttribute('aria-required')).toBe('true')
    expect(document.querySelector('.field-label--required')).toBeNull()
  })

  it('renders an inline error wired with aria-invalid and aria-describedby', () => {
    render(
      <>
        <TextField label="Birth date" hint="Day it happened" error="Enter the birth date." />
        <SelectField label="Sex" error="Pick one">
          <option value="">Not set</option>
        </SelectField>
        <TextAreaField label="Note" error="Too long" />
      </>,
    )
    const input = screen.getByLabelText('Birth date')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const describedBy = input.getAttribute('aria-describedby')?.split(' ') ?? []
    expect(describedBy).toEqual([`${input.id}-hint`, `${input.id}-error`])
    expect(document.getElementById(`${input.id}-error`)?.textContent).toBe('Enter the birth date.')

    const select = screen.getByRole('combobox', { name: 'Sex' })
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(select.getAttribute('aria-describedby')).toBe(`${select.id}-error`)
    expect(screen.getByLabelText('Note').getAttribute('aria-invalid')).toBe('true')
  })

  it('leaves valid fields without aria-invalid or describedby', () => {
    render(<TextField label="Name" />)
    const input = screen.getByLabelText('Name')
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(input.getAttribute('aria-describedby')).toBeNull()
  })

  it('renders a standalone label as a legend or span', () => {
    render(
      <fieldset>
        <FieldLabel as="legend" required>
          Baby name
        </FieldLabel>
        <FieldLabel as="span" optional>
          Profile photo
        </FieldLabel>
      </fieldset>,
    )
    expect(screen.getByText('Baby name').tagName).toBe('LEGEND')
    expect(screen.getByText('Baby name').className).toContain('field-label--required')
    expect(screen.getByText('(optional)').parentElement?.tagName).toBe('SPAN')
  })
})

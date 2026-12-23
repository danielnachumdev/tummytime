import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../src/i18n'
import { OtpInput } from '../../src/components/OtpInput'

function Harness({
  initial = '',
  invalid = false,
  onComplete,
}: {
  initial?: string
  invalid?: boolean
  onComplete?: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <OtpInput
      label="Code"
      hint="Six digits"
      value={value}
      onChange={setValue}
      onComplete={onComplete}
      invalid={invalid}
    />
  )
}

function slots(container: HTMLElement) {
  return Array.from(container.querySelectorAll('.otp-slot')).map((el) => el.textContent)
}

function paste(input: HTMLElement, text: string) {
  fireEvent.paste(input, { clipboardData: { getData: () => text } })
}

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'))
  document.documentElement.dir = 'ltr'
})

describe('OtpInput', () => {
  it('is one labelled one-time-code field with a numeric keyboard', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(input.getAttribute('autocomplete')).toBe('one-time-code')
    expect(input.getAttribute('inputmode')).toBe('numeric')
    expect(input.getAttribute('type')).toBe('text')
    expect(input.getAttribute('pattern')).toBe('[0-9]{6}')
    expect(input.maxLength).toBe(6)
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByText('Six digits').id)
  })

  it('fills one box per typed digit and ignores anything else', () => {
    const { container } = render(<Harness />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '4' } })
    fireEvent.change(input, { target: { value: '4a' } })
    fireEvent.change(input, { target: { value: '48' } })
    expect(input.value).toBe('48')
    expect(slots(container)).toEqual(['4', '8', '', '', '', ''])
    fireEvent.change(input, { target: { value: '48 x-' } })
    expect(input.value).toBe('48')
  })

  it('caps the code at six digits', () => {
    render(<Harness />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '12345678' } })
    expect(input.value).toBe('123456')
  })

  it('fills every box from a pasted or autofilled code', () => {
    const { container } = render(<Harness />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    paste(input, ' 123-456 ')
    expect(input.value).toBe('123456')
    expect(slots(container)).toEqual(['1', '2', '3', '4', '5', '6'])
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.change(input, { target: { value: '654321' } })
    expect(slots(container)).toEqual(['6', '5', '4', '3', '2', '1'])
  })

  it('appends a partial paste and ignores a paste without digits', () => {
    render(<Harness initial="12" />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    input.setSelectionRange(2, 2)
    paste(input, 'abc')
    expect(input.value).toBe('12')
    paste(input, '34')
    expect(input.value).toBe('1234')
  })

  it('removes the last digit on backspace', () => {
    const { container } = render(<Harness initial="1234" />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '123' } })
    expect(slots(container)).toEqual(['1', '2', '3', '', '', ''])
  })

  it('highlights the next empty box while focused and keeps the caret at the end', () => {
    const { container } = render(<Harness initial="12" />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    fireEvent.focus(input)
    const active = container.querySelectorAll('.otp-slot[data-active]')
    expect(active).toHaveLength(1)
    expect(Array.from(container.querySelectorAll('.otp-slot')).indexOf(active[0])).toBe(2)
    expect(container.querySelector('.otp-caret')).toBeTruthy()
    input.setSelectionRange(0, 1)
    fireEvent.select(input)
    expect(input.selectionStart).toBe(2)
    input.setSelectionRange(0, 2)
    fireEvent.select(input)
    expect(input.selectionStart).toBe(0)
    fireEvent.blur(input)
    expect(container.querySelector('.otp-slot[data-active]')).toBeNull()
  })

  it('fires onComplete once when the sixth digit arrives', () => {
    const onComplete = vi.fn()
    render(<Harness onComplete={onComplete} />)
    const input = screen.getByLabelText('Code') as HTMLInputElement
    fireEvent.change(input, { target: { value: '12345' } })
    expect(onComplete).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '123456' } })
    fireEvent.change(input, { target: { value: '1234567' } })
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(onComplete).toHaveBeenCalledWith('123456')
  })

  it('marks an invalid code for assistive tech and the boxes', () => {
    const { container, rerender } = render(<Harness invalid />)
    expect(screen.getByLabelText('Code').getAttribute('aria-invalid')).toBe('true')
    expect(container.querySelector('.otp--invalid')).toBeTruthy()
    rerender(<Harness />)
    expect(screen.getByLabelText('Code').getAttribute('aria-invalid')).toBeNull()
  })

  it('locks the boxes while read-only', () => {
    const { container } = render(
      <OtpInput label="Code" value="12" onChange={() => {}} readOnly />,
    )
    expect(container.querySelector('.otp--locked')).toBeTruthy()
    expect((screen.getByLabelText('Code') as HTMLInputElement).readOnly).toBe(true)
  })

  it('keeps the digits left-to-right in Hebrew', async () => {
    await act(() => i18n.changeLanguage('he'))
    document.documentElement.dir = 'rtl'
    const { container } = render(
      <div dir="rtl">
        <Harness initial="123" />
      </div>,
    )
    expect(container.querySelector('.otp')?.getAttribute('dir')).toBe('ltr')
    expect(screen.getByLabelText('Code').getAttribute('dir')).toBe('ltr')
    expect(slots(container).slice(0, 3)).toEqual(['1', '2', '3'])
  })
})

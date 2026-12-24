import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Select } from '../../src/components/Select'

describe('Select', () => {
  it('opens, chooses with the keyboard, and skips a disabled option', () => {
    const onChange = vi.fn()
    render(
      <Select aria-label="Demo kind" defaultValue="pee" onChange={onChange}>
        <option value="pee">Pee</option>
        <option value="sleep" disabled>
          Sleep
        </option>
        <option value="solids">Solids</option>
      </Select>,
    )
    const trigger = screen.getByRole('combobox', { name: 'Demo kind' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeTruthy()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ target: { value: 'solids' } }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes on Escape and outside click, and typeahead jumps to a match', () => {
    render(
      <div>
        <Select aria-label="Demo side" defaultValue="">
          <option value="">Unspecified</option>
          <option value="left">Left</option>
          <option value="right">Right</option>
        </Select>
        <button type="button">Outside</button>
      </div>,
    )
    const trigger = screen.getByRole('combobox', { name: 'Demo side' })
    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'r' })
    expect(screen.getByRole('option', { name: 'Right' }).className).toContain('is-active')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()

    fireEvent.click(trigger)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('filters a searchable list from the field inside the menu', () => {
    const onChange = vi.fn()
    render(
      <Select aria-label="Zone" defaultValue="auto" searchable searchLabel="Search zones" onChange={onChange}>
        <option value="auto">Automatic (Asia/Jerusalem)</option>
        <option value="Pacific/Honolulu">Pacific/Honolulu</option>
        <option value="Europe/Paris">Europe/Paris</option>
      </Select>,
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Zone' }))
    const search = screen.getByLabelText('Search zones')
    expect(screen.getByRole('listbox').contains(search)).toBe(false)
    fireEvent.change(search, { target: { value: 'honolulu' } })
    expect(screen.queryByRole('option', { name: 'Europe/Paris' })).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: 'Pacific/Honolulu' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ target: { value: 'Pacific/Honolulu' } }))
  })

  it('keeps a long list scrolled after the menu itself scrolls', () => {
    render(
      <Select aria-label="Zone" defaultValue="zone-0" searchable searchLabel="Search zones">
        {Array.from({ length: 30 }, (_, index) => (
          <option key={index} value={`zone-${index}`}>{`Zone ${index}`}</option>
        ))}
      </Select>,
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Zone' }))
    const menu = document.querySelector('.select-menu')
    expect(menu).toBeTruthy()
    const options = [...menu!.querySelectorAll<HTMLElement>('[role=option]')]
    Object.defineProperty(menu, 'clientHeight', { configurable: true, value: 160 })
    options.forEach((node, index) => {
      Object.defineProperty(node, 'offsetTop', { configurable: true, value: index * 40 })
      Object.defineProperty(node, 'offsetHeight', { configurable: true, value: 40 })
    })
    menu!.scrollTop = 480
    fireEvent.scroll(menu!)
    expect(menu!.scrollTop).toBe(480)

    const trigger = screen.getByRole('combobox', { name: 'Zone' })
    fireEvent.keyDown(trigger, { key: 'End' })
    expect(menu!.scrollTop).toBeGreaterThan(480)
  })

  it('keeps an uncontrolled choice and ignores a disabled select', () => {
    render(
      <>
        <Select aria-label="Open side" defaultValue="left">
          <option value="left">Left</option>
          <option value="right">Right</option>
        </Select>
        <Select aria-label="Locked side" defaultValue="left" disabled>
          <option value="left">Left</option>
        </Select>
      </>,
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Open side' }))
    fireEvent.click(screen.getByRole('option', { name: 'Right' }))
    expect(screen.getByRole('combobox', { name: 'Open side' }).textContent).toContain('Right')
    fireEvent.click(screen.getByRole('combobox', { name: 'Locked side' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

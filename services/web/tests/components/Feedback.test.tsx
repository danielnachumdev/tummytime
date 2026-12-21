import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { apiErrorMessage, EmptyState, errorMessage, LoadingState, Notice } from '../../src/components/Feedback'

describe('Feedback helpers', () => {
  it('prefers Error messages and falls back otherwise', () => {
    expect(errorMessage(new Error('Nope'), 'fallback')).toBe('Nope')
    expect(errorMessage('Nope', 'fallback')).toBe('fallback')
    expect(errorMessage(new Error(''), 'fallback')).toBe('fallback')
    expect(
      errorMessage(
        new Error('[{"input":{"password":"dummy-secret-password"}}]'),
        'fallback',
      ),
    ).toBe('fallback')
  })

  it('translates the safe validation detail', () => {
    const t = (key: string) => (key === 'invalidRequest' ? 'Check the details and try again.' : key)
    expect(apiErrorMessage(new Error('Invalid request'), t)).toBe('Check the details and try again.')
    expect(apiErrorMessage(new Error('Invalid credentials'), t)).toBe('Invalid credentials')
  })

  it('renders notice, empty, and loading states', () => {
    render(
      <>
        <Notice tone="error" title="Could not save">
          Try again
        </Notice>
        <EmptyState icon="baby" title="No babies yet" body="Add a demo baby" />
        <LoadingState label="Loading demo" />
      </>,
    )
    expect(screen.getByRole('alert').textContent).toContain('Could not save')
    expect(screen.getByText('No babies yet')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Loading demo')
  })
})

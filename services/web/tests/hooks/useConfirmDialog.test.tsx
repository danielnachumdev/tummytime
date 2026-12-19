import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useConfirmDialog } from '../../src/hooks/useConfirmDialog'

function Harness({ onResult }: { onResult: (ok: boolean) => void }) {
  const { confirm, dialog } = useConfirmDialog()
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void confirm({
            title: 'Delete measurement',
            message: 'Remove this demo row?',
            confirmLabel: 'Delete',
            danger: true,
          }).then(onResult)
        }}
      >
        Ask
      </button>
      {dialog}
    </div>
  )
}

describe('useConfirmDialog', () => {
  it('resolves true on confirm and false on cancel', async () => {
    const results: boolean[] = []
    render(<Harness onResult={(ok) => results.push(ok)} />)
    await act(async () => {
      screen.getByText('Ask').click()
    })
    expect(screen.getByText('Delete measurement')).toBeTruthy()
    await act(async () => {
      screen.getByText('Delete').click()
    })
    expect(results).toEqual([true])

    await act(async () => {
      screen.getByText('Ask').click()
    })
    await act(async () => {
      screen.getByRole('button', { name: /cancel/i }).click()
    })
    expect(results).toEqual([true, false])
  })
})

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TransferProgressBar } from '../../src/components/TransferProgressBar'
import { AppProviders } from '../helpers/render'

describe('TransferProgressBar', () => {
  it('renders nothing without progress and shows determinate download progress', () => {
    const { rerender } = render(
      <AppProviders>
        <TransferProgressBar progress={null} />
      </AppProviders>,
    )
    expect(screen.queryByRole('progressbar')).toBeNull()

    rerender(
      <AppProviders>
        <TransferProgressBar
          progress={{
            direction: 'download',
            phase: 'downloading',
            loaded: 4,
            total: 8,
            ratio: 0.5,
          }}
        />
      </AppProviders>,
    )
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50')
    expect(screen.getByText(/Downloading/)).toBeTruthy()
  })

  it('shows an indeterminate preparing state', () => {
    render(
      <AppProviders>
        <TransferProgressBar
          progress={{
            direction: 'download',
            phase: 'preparing',
            loaded: 0,
            total: null,
            ratio: null,
          }}
        />
      </AppProviders>,
    )
    expect(screen.getByText('Preparing…')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBeNull()
  })
})

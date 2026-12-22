import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CareStatsSection } from '../../src/pages/log/CareStatsSection'
import { AppProviders } from '../helpers/render'
import { emptyStats } from '../helpers/fixtures'

describe('CareStatsSection', () => {
  it('uses paired diaper_changes instead of adding pee and poop', () => {
    render(
      <AppProviders>
        <CareStatsSection
          stats={{
            ...emptyStats,
            counts: { pee: 1, poop: 1 },
            diaper_changes: 1,
          }}
          events={[]}
          statsWindow="today"
          onWindow={() => undefined}
        />
      </AppProviders>,
    )
    const diapers = screen.getByText('Diapers').closest('.stat')
    expect(diapers?.textContent).toContain('1')
    expect(diapers?.textContent).not.toContain('2')
  })
})

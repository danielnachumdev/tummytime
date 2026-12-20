import { describe, expect, it } from 'vitest'
import { celebrationPeriod, celebrationTitle } from '../../src/lib/celebrations'

const t = ((key: string, vars?: Record<string, string>) =>
  `${key}:${vars ? JSON.stringify(vars) : ''}`) as never

describe('celebration labels', () => {
  it('maps week, month, and later birthday keys', () => {
    expect(celebrationTitle(t, 'week1', 'Demo Baby')).toContain('celebration_week1')
    expect(celebrationTitle(t, 'year2', 'Demo Baby')).toContain('celebration_year')
    expect(celebrationPeriod(t, 'month3')).toContain('celebratePeriod_month3')
    expect(celebrationPeriod(t, 'year4')).toContain('celebratePeriod_year')
  })
})

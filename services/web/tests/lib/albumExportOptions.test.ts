import { describe, expect, it } from 'vitest'
import { albumExportOptionsFromCatalog } from '../../src/lib/albumExportOptions'

describe('albumExportOptionsFromCatalog', () => {
  it('maps known catalog rows and drops unknown types', () => {
    const options = albumExportOptionsFromCatalog([
      {
        type_id: 'share',
        label: 'Share',
        kind: 'link',
        requires_lupa_oauth: false,
        requires_pages: true,
      },
      {
        type_id: 'unknown',
        label: 'Nope',
        kind: 'file',
        requires_lupa_oauth: false,
        requires_pages: false,
      },
      {
        type_id: 'epb',
        label: 'Classic',
        kind: 'file',
        requires_lupa_oauth: false,
        requires_pages: true,
      },
      {
        type_id: 'lupa_mcp',
        label: 'Online',
        kind: 'remote',
        requires_lupa_oauth: true,
        requires_pages: true,
      },
    ])

    expect(options.map((row) => row.id)).toEqual(['share', 'epb', 'lupa_mcp'])
    expect(options[0]).toMatchObject({
      labelKey: 'albumExportOptionShare',
      hintKey: 'albumExportShareHint',
      requiresPages: true,
      requiresLupaOauth: false,
    })
    expect(options[2].requiresLupaOauth).toBe(true)
  })
})

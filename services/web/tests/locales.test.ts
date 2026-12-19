import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'locales')

function localeKeys(lang: 'en' | 'he'): string[] {
  const raw = readFileSync(join(root, lang, 'common.json'), 'utf8')
  return Object.keys(JSON.parse(raw) as Record<string, unknown>).sort()
}

describe('locale keys', () => {
  it('keeps English and Hebrew keys in sync', () => {
    const enKeys = localeKeys('en')
    const heKeys = localeKeys('he')
    expect(heKeys.filter((key) => !enKeys.includes(key))).toEqual([])
    expect(enKeys.filter((key) => !heKeys.includes(key))).toEqual([])
  })
})

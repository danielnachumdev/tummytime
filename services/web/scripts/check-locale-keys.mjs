import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'locales')
const en = JSON.parse(fs.readFileSync(path.join(root, 'en', 'common.json'), 'utf8'))
const he = JSON.parse(fs.readFileSync(path.join(root, 'he', 'common.json'), 'utf8'))
const enKeys = Object.keys(en).sort()
const heKeys = Object.keys(he).sort()
const missingHe = enKeys.filter((k) => !heKeys.includes(k))
const missingEn = heKeys.filter((k) => !enKeys.includes(k))
if (missingHe.length || missingEn.length) {
  console.error('Locale key mismatch', { missingHe, missingEn })
  process.exit(1)
}
console.log(`locales ok (${enKeys.length} keys)`)

/**
 * Unit checks for Settings version / upgrade label helpers (Waymark-style).
 * Run via: npm test
 */
import {
  appVersionLabelParts,
  hasUsableVersion,
  showVersionUpgrade,
} from '../src/lib/appVersion.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

function assertEqual(a, b, msg) {
  assert(a === b, `${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`)
}

function assertDeepEqual(a, b, msg) {
  assert(
    JSON.stringify(a) === JSON.stringify(b),
    `${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`,
  )
}

assertEqual(hasUsableVersion(null), false, 'null → no version')
assertEqual(hasUsableVersion({ version: '', latest_version: null, update_available: false, release_url: null }), false, 'empty → no version')
assertEqual(
  hasUsableVersion({ version: '0.1.15', latest_version: null, update_available: false, release_url: null }),
  true,
  'semver → usable',
)

const current = {
  version: '0.1.15',
  latest_version: '0.1.15',
  update_available: false,
  release_url: null,
}
assertEqual(showVersionUpgrade(current), false, 'equal → no upgrade')
assertDeepEqual(appVersionLabelParts(current), { kind: 'current', current: '0.1.15' }, 'current label')

const upgrade = {
  version: '0.1.15',
  latest_version: '0.1.20',
  update_available: true,
  release_url: 'https://github.com/danielnachumdev/tummytime/releases/tag/v0.1.20',
}
assertEqual(showVersionUpgrade(upgrade), true, 'newer → upgrade')
assertDeepEqual(
  appVersionLabelParts(upgrade),
  { kind: 'upgrade', current: '0.1.15', latest: '0.1.20' },
  'upgrade label parts',
)

const softFail = {
  version: '0.1.15',
  latest_version: null,
  update_available: false,
  release_url: null,
}
assertEqual(showVersionUpgrade(softFail), false, 'missing latest → no false upgrade')

console.log('test-app-version: ok')

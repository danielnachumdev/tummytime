/**
 * Unit checks for avatar upload size gate (compression itself needs a browser canvas).
 * Run via: npm run test:compress-image
 */
import { AVATAR_UPLOAD_MAX_BYTES } from '../src/lib/compressImage.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(AVATAR_UPLOAD_MAX_BYTES === 5 * 1024 * 1024, 'avatar max must be 5MB')
assert(AVATAR_UPLOAD_MAX_BYTES === 5242880, '5 * 1024 * 1024')

console.log('test-compress-image: ok')

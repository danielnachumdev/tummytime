/**
 * Unit checks for multi-file media upload progress math.
 * Run via: npm run test:media-upload
 */
import { overallMediaUploadRatio } from '../src/lib/mediaUpload.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

assert(overallMediaUploadRatio(0, 0, 'preparing', null) === 0, 'empty batch')
assert(overallMediaUploadRatio(0, 2, 'preparing', null) === 0, 'first file preparing')
assert(overallMediaUploadRatio(0, 2, 'uploading', 0.5) === 0.25, 'halfway first of two')
assert(overallMediaUploadRatio(1, 2, 'preparing', null) === 0.5, 'second file start')
assert(overallMediaUploadRatio(1, 2, 'uploading', 1) === 1, 'done')
assert(overallMediaUploadRatio(0, 1, 'uploading', 1.5) === 1, 'clamp high')
assert(overallMediaUploadRatio(0, 1, 'uploading', -1) === 0, 'clamp low')

console.log('test-media-upload: ok')

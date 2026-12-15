/**
 * Unit checks for square avatar crop math (pan / zoom → source rect).
 * Run via: npm run test:avatar-crop
 */
import {
  AVATAR_CROP_MAX_ZOOM,
  AVATAR_CROP_MIN_ZOOM,
  AVATAR_CROP_OUTPUT_SIZE,
  clampCropOffset,
  coverScale,
  sourceCropRect,
} from '../src/lib/avatarCrop.ts'

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

function nearly(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps
}

assert(AVATAR_CROP_MIN_ZOOM === 1, 'min zoom')
assert(AVATAR_CROP_MAX_ZOOM === 3, 'max zoom')
assert(AVATAR_CROP_OUTPUT_SIZE === 512, 'output size')

// Landscape 400×200 into 100px square → cover scale = 100/200 = 0.5
assert(nearly(coverScale(400, 200, 100), 0.5), 'cover landscape')
// Portrait 200×400 → same
assert(nearly(coverScale(200, 400, 100), 0.5), 'cover portrait')
// Square
assert(nearly(coverScale(300, 300, 100), 1 / 3), 'cover square')

// At zoom 1, landscape centered: crop is middle 200×200 of 400×200
{
  const r = sourceCropRect(400, 200, 100, 1, 0, 0)
  assert(nearly(r.sw, 200) && nearly(r.sh, 200), 'crop size at zoom 1')
  assert(nearly(r.sx, 100) && nearly(r.sy, 0), 'centered landscape crop')
}

// Positive offset moves the image right → viewport shows the left of the source
{
  const clamped = clampCropOffset(400, 200, 100, 1, 9999, 0)
  assert(nearly(clamped.x, 50), 'pan clamps to maxX')
  const r = sourceCropRect(400, 200, 100, 1, clamped.x, clamped.y)
  assert(nearly(r.sx, 0), 'max pan shows image left')
  assert(nearly(r.sy, 0) && nearly(r.sw, 200), 'max pan keeps square')
}

// Negative offset → viewport shows the right of the source
{
  const clamped = clampCropOffset(400, 200, 100, 1, -9999, 0)
  assert(nearly(clamped.x, -50), 'pan clamps to -maxX')
  const r = sourceCropRect(400, 200, 100, 1, clamped.x, clamped.y)
  assert(nearly(r.sx, 200), 'min pan shows image right')
}

// Zoom 2 halves the source window
{
  const r = sourceCropRect(400, 200, 100, 2, 0, 0)
  assert(nearly(r.sw, 100) && nearly(r.sh, 100), 'zoom 2 crop size')
  assert(nearly(r.sx, 150) && nearly(r.sy, 50), 'zoom 2 stays centered')
}

console.log('test-avatar-crop: ok')

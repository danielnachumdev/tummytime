import { describe, expect, it } from 'vitest'
import { placeAnchoredMenu } from '../../src/pages/album/albumExportMenu'

describe('placeAnchoredMenu', () => {
  it('opens below the trigger in LTR and clamps to the viewport', () => {
    const anchor = document.createElement('div')
    const button = document.createElement('button')
    anchor.appendChild(button)
    const menu = document.createElement('div')
    document.body.append(anchor, menu)

    viRect(button, { top: 40, bottom: 72, left: 20, right: 120 })
    Object.defineProperty(menu, 'scrollHeight', { configurable: true, value: 180 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })

    const placed = placeAnchoredMenu(anchor, menu, false)
    expect(placed.width).toBeGreaterThan(0)
    expect(placed.top).toBeGreaterThan(72)
    expect(menu.style.width).toBe(`${placed.width}px`)
  })

  it('opens above when there is no room below and aligns RTL to the left edge', () => {
    const anchor = document.createElement('div')
    document.body.appendChild(anchor)
    const menu = document.createElement('div')
    document.body.appendChild(menu)
    viRect(anchor, { top: 740, bottom: 780, left: 300, right: 380 })
    Object.defineProperty(menu, 'scrollHeight', { configurable: true, value: 240 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 400 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })

    const placed = placeAnchoredMenu(anchor, menu, true)
    expect(placed.top).toBeLessThan(740)
    expect(placed.left).toBeGreaterThanOrEqual(8)
  })
})

function viRect(
  el: HTMLElement,
  box: { top: number; bottom: number; left: number; right: number },
) {
  el.getBoundingClientRect = () =>
    ({
      ...box,
      width: box.right - box.left,
      height: box.bottom - box.top,
      x: box.left,
      y: box.top,
      toJSON() {
        return box
      },
    }) as DOMRect
}

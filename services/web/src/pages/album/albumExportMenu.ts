/** Keep the Share & export menu inside the visual viewport on narrow screens. */
const MENU_PAD_PX = 8
const MENU_GAP_PX = 6
const MENU_MAX_WIDTH_PX = 22 * 16

export type MenuPlacement = {
  top: number
  left: number
  width: number
  maxHeight: number
}

export function placeAnchoredMenu(
  anchor: HTMLElement,
  menu: HTMLElement,
  rtl: boolean,
): MenuPlacement {
  const trigger = anchor.querySelector('button') ?? anchor
  const rect = trigger.getBoundingClientRect()
  const vw = window.visualViewport?.width ?? window.innerWidth
  const vh = window.visualViewport?.height ?? window.innerHeight
  const offsetTop = window.visualViewport?.offsetTop ?? 0
  const offsetLeft = window.visualViewport?.offsetLeft ?? 0
  const width = Math.min(MENU_MAX_WIDTH_PX, vw - MENU_PAD_PX * 2)

  menu.style.width = `${width}px`
  menu.style.maxHeight = 'none'
  const naturalHeight = menu.scrollHeight
  const maxAllowed = Math.min(vh * 0.7, vh - MENU_PAD_PX * 2)
  const spaceBelow = vh - (rect.bottom - offsetTop) - MENU_GAP_PX - MENU_PAD_PX
  const spaceAbove = rect.top - offsetTop - MENU_GAP_PX - MENU_PAD_PX
  const openBelow = spaceBelow >= Math.min(naturalHeight, 12 * 16) || spaceBelow >= spaceAbove
  const maxHeight = Math.max(8 * 16, Math.min(maxAllowed, openBelow ? spaceBelow : spaceAbove))
  const height = Math.min(naturalHeight, maxHeight)
  let left = rtl ? rect.left - offsetLeft : rect.right - offsetLeft - width
  left = Math.min(Math.max(MENU_PAD_PX + offsetLeft, left), offsetLeft + vw - MENU_PAD_PX - width)
  const top = openBelow
    ? rect.bottom + MENU_GAP_PX
    : Math.max(MENU_PAD_PX + offsetTop, rect.top - MENU_GAP_PX - height)
  return { top, left, width, maxHeight }
}

const PATHS = {
  home: 'M3.5 11 12 4l8.5 7M5.5 9.5V20h5v-5.5h3V20h5V9.5',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 7v5l3.5 2',
  sprout: 'M12 21v-9M12 12c0-4.2 3-7.5 8-7.5 0 5-3 7.5-8 7.5zM12 14.5C12 11 9.5 8.5 4.5 8.5c0 4 2.5 6 7.5 6z',
  music: 'M9 18V5.5l11-2V16M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  drop: 'M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z',
  diaper: 'M3.5 7h17v3.5a8.5 8.5 0 0 1-17 0zM8 7v3a4 4 0 0 0 8 0V7',
  /** Soft stacked-mound outline (abstract diaper-stool mark). */
  poop: 'M12 6.8c1.4 0 2.5 1 2.5 2.2S13.4 11.2 12 11.2 9.5 10.2 9.5 9 10.6 6.8 12 6.8zM12 10.5c2.2 0 4 1.35 4 3.05S14.2 16.6 12 16.6s-4-1.35-4-3.05 1.8-3.05 4-3.05zM12 15.2c2.95 0 5.4 1.5 5.4 3.35S14.95 21.9 12 21.9s-5.4-1.5-5.4-3.35 2.45-3.35 5.4-3.35z',
  /** Baby bottle: nipple, collar, body, measure ticks. */
  bottle:
    'M12 2.6c1.15 0 2 .75 2 1.7V5.4H10V4.3c0-.95.85-1.7 2-1.7zM7.5 5.4h9M8.6 5.4v2h6.8v-2M8.6 7.4h6.8v10.6a2.4 2.4 0 0 1-2.4 2.4h-2a2.4 2.4 0 0 1-2.4-2.4V7.4zM10.6 11.2h2.8M10.6 14.2h2.8M10.6 17.2h2',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  /**
   * Fuller breast outline (right-facing); nipple/areola offset outward.
   * Left uses scaleX(-1) so the offset mirrors for L/R distinction.
   */
  breastRight:
    'M12 3.1c3.65 0 6.4 2.9 6.4 6.55 0 4.55-3.25 7.95-6.4 10.75-3.15-2.8-6.4-6.2-6.4-10.75C5.6 6 8.35 3.1 12 3.1zM14.55 8.55a1.85 1.85 0 1 0 0-.02',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
  bulb: 'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  scale: 'M5 5h14l1 14H4zM9 9.5a3 3 0 0 1 6 0M12 9.5l1.4-1.6',
  baby: 'M12 20.5a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.3 11.5h.01M14.7 11.5h.01M10 15c1.2.9 2.8.9 4 0M12 4.5c0-1.3.8-2 2-2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  zoomIn: 'M10.2 17.4a7.2 7.2 0 1 1 0-14.4 7.2 7.2 0 0 1 0 14.4zM15.4 15.4 21 21M10.2 6.6v7.2M6.6 10.2h7.2',
  zoomOut: 'M10.2 17.4a7.2 7.2 0 1 1 0-14.4 7.2 7.2 0 0 1 0 14.4zM15.4 15.4 21 21M6.6 10.2h7.2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  chevronDown: 'M6 9l6 6 6-6',
  chevronRight: 'M9 6l6 6-6 6',
  chevronLeft: 'M15 6l-6 6 6 6',
  book: 'M12 6.5C10.3 5.2 7.8 4.5 4 4.5v13c3.8 0 6.3.7 8 2 1.7-1.3 4.2-2 8-2v-13c-3.8 0-6.3.7-8 2zM12 6.5v13',
  image: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 17.5M15.5 9.2a1.2 1.2 0 1 0 0-.02',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  play: 'M7.5 4.8v14.4L19 12z',
  pause: 'M8.5 5v14M15.5 5v14',
  upload: 'M12 20V9M7 13.5 12 8.5l5 5M5 4h14',
  download: 'M12 4v11M7 10.5 12 15.5l5-5M5 20h14',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  /** Local audio file: page with folded corner and a musical note. */
  mp3: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M10.2 17.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM11.8 15.6V11l3.4-.8v3.6',
  youtube:
    'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  spotify:
    'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4l10.5-10.5-4-4L4 16v4zM14.5 5.5l4 4',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  monitor: 'M3.5 5h17v11h-17zM9 20h6M12 16v4',
  globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  bell: 'M6 9a6 6 0 1 1 12 0c0 3.5 1.5 5 2 6H4c.5-1 2-2.5 2-6zM10 19a2 2 0 0 0 4 0',
  userPlus: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M19 8v6M16 11h6',
  user: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a8 8 0 0 1 16 0v1',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v5M12 7.5h.01',
  alert: 'M12 8v5M12 16.5h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  lock: 'M5.5 11h13v9.5h-13zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 14.5v2.5',
  key: 'M15 7a4 4 0 1 1-2.3 7.3L8 19H5v-3l4.7-4.7A4 4 0 0 1 15 7zM15 9.2a1.8 1.8 0 1 0 0-.05',
} as const

export type IconName = keyof typeof PATHS | 'breastLeft'

type Props = {
  name: IconName
  size?: number
  className?: string
}

const DIRECTIONAL = new Set<IconName>(['arrowLeft', 'arrowRight', 'chevronRight', 'chevronLeft'])
const FILLED = new Set<IconName>(['youtube', 'spotify'])

export function Icon({ name, size = 20, className }: Props) {
  const pathName = name === 'breastLeft' ? 'breastRight' : name
  const flipBreast = name === 'breastLeft'
  const filled = FILLED.has(name)
  const cls = [
    'icon',
    DIRECTIONAL.has(name) && 'flip-rtl',
    flipBreast && 'flip-x',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      fillRule={filled ? 'evenodd' : undefined}
      clipRule={filled ? 'evenodd' : undefined}
      aria-hidden="true"
    >
      <path d={PATHS[pathName as keyof typeof PATHS]} />
    </svg>
  )
}

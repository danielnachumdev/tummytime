import { createContext, useContext, useId, type ReactNode } from 'react'

const ArtId = createContext('ex')

export function useArtId() {
  return useContext(ArtId)
}

export type Look = 'left' | 'right' | 'front' | 'down'
type Tone = 'skin' | 'onesie' | 'shirt' | 'pants'

function capsule(x1: number, y1: number, x2: number, y2: number, r: number) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy) || 1
  const nx = (-dy / len) * r
  const ny = (dx / len) * r
  return `M${x1 + nx} ${y1 + ny}L${x2 + nx} ${y2 + ny}A${r} ${r} 0 0 1 ${x2 - nx} ${y2 - ny}L${x1 - nx} ${y1 - ny}A${r} ${r} 0 0 1 ${x1 + nx} ${y1 + ny}Z`
}

export function Scene({ children }: { children: ReactNode }) {
  const uid = useId().replace(/:/g, '')
  return (
    <ArtId.Provider value={uid}>
      <svg className="exercise-figure" viewBox="0 0 360 220" aria-hidden="true" focusable="false" direction="ltr">
        <defs>
          <linearGradient id={`${uid}-wall`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="var(--ex-wall-top)" />
            <stop offset="100%" stopColor="var(--ex-wall-bot)" />
          </linearGradient>
          <linearGradient id={`${uid}-floor`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ex-floor-top)" />
            <stop offset="100%" stopColor="var(--ex-floor-bot)" />
          </linearGradient>
          <radialGradient id={`${uid}-glow`} cx="30%" cy="8%" r="55%">
            <stop offset="0%" stopColor="#fffaf3" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#fffaf3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="360" height="220" fill={`url(#${uid}-wall)`} />
        <rect width="360" height="220" fill={`url(#${uid}-glow)`} />
        <rect className="ex-frame" x="292" y="22" width="46" height="36" rx="4" />
        <rect className="ex-frame-inner" x="297" y="27" width="36" height="26" rx="2" />
        <circle className="ex-leaf" cx="30" cy="138" r="11" />
        <circle className="ex-leaf" cx="42" cy="132" r="9" />
        <rect className="ex-pot" x="24" y="146" width="22" height="16" rx="3" />
        <rect y="164" width="360" height="56" fill={`url(#${uid}-floor)`} />
        <path className="ex-floor-line" d="M0 164h360" />
        {children}
      </svg>
    </ArtId.Provider>
  )
}

export function Mat({ x = 36, w = 250 }: { x?: number; w?: number }) {
  return (
    <g>
      <ellipse className="ex-shadow" cx={x + w / 2} cy="172" rx={w / 2.1} ry="6" />
      <rect className="ex-mat" x={x} y="152" width={w} height="20" rx="10" />
      <path className="ex-mat-stitch" d={`M${x + 14} 162h${w - 28}`} />
    </g>
  )
}

export function Shadow({ cx, rx = 36, cy = 170 }: { cx: number; rx?: number; cy?: number }) {
  return <ellipse className="ex-shadow" cx={cx} cy={cy} rx={rx} ry="5" />
}

export function Toy({ x, y, r = 12, kind = 'ball' }: { x: number; y: number; r?: number; kind?: 'ball' | 'ring' | 'block' }) {
  if (kind === 'block') {
    return (
      <g>
        <rect className="ex-block" x={x - r} y={y - r} width={r * 2} height={r * 2} rx="5" />
        <circle className="ex-block-dot" cx={x - 3} cy={y - 2} r="2.2" />
        <circle className="ex-block-dot" cx={x + 4} cy={y + 3} r="2.2" />
      </g>
    )
  }
  if (kind === 'ring') {
    return (
      <g>
        <circle className="ex-ring" cx={x} cy={y} r={r} />
        <circle className="ex-ring-hole" cx={x} cy={y} r={r * 0.42} />
      </g>
    )
  }
  return (
    <g>
      <circle className="ex-ball" cx={x} cy={y} r={r} />
      <ellipse className="ex-ball-shine" cx={x - r * 0.3} cy={y - r * 0.32} rx={r * 0.26} ry={r * 0.16} />
      <path className="ex-ball-seam" d={`M${x - r * 0.7} ${y}c${r * 0.4} ${r * 0.55} ${r} ${r * 0.55} ${r * 1.4} 0`} />
    </g>
  )
}

export function Cushion({ x, y, w = 64, h = 24 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <g>
      <rect className="ex-cushion" x={x} y={y} width={w} height={h} rx={h / 2} />
      <path className="ex-cushion-seam" d={`M${x + 12} ${y + h / 2}h${w - 24}`} />
    </g>
  )
}

export function Sofa({ x, y, w = 130 }: { x: number; y: number; w?: number }) {
  return (
    <g>
      <rect className="ex-sofa-back" x={x + 10} y={y} width={w - 20} height="48" rx="12" />
      <rect className="ex-sofa" x={x} y={y + 36} width={w} height="28" rx="10" />
      <rect className="ex-sofa-arm" x={x - 4} y={y + 24} width="20" height="40" rx="9" />
      <rect className="ex-sofa-arm" x={x + w - 16} y={y + 24} width="20" height="40" rx="9" />
    </g>
  )
}

export function Step({ x, y, w = 80 }: { x: number; y: number; w?: number }) {
  return <rect className="ex-step" x={x} y={y} width={w} height="24" rx="6" />
}

export function Cart({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path className="ex-cart-handle" d={`M${x} ${y - 6}c-16 0-20-14-16-26`} />
      <rect className="ex-cart" x={x} y={y - 20} width="56" height="28" rx="8" />
      <circle className="ex-wheel" cx={x + 14} cy={y + 14} r="7.5" />
      <circle className="ex-wheel" cx={x + 42} cy={y + 14} r="7.5" />
    </g>
  )
}

export function Motion({ d, head }: { d: string; head: string }) {
  return (
    <g>
      <path className="ex-motion" d={d} />
      <path className="ex-motion-head" d={head} />
    </g>
  )
}

export function Note({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <ellipse className="ex-note" cx={x} cy={y + 11} rx="5.5" ry="4" transform={`rotate(-16 ${x} ${y + 11})`} />
      <rect className="ex-note" x={x + 3.6} y={y - 12} width="2.4" height="23" rx="1" />
    </g>
  )
}

export function Limb({
  x1,
  y1,
  x2,
  y2,
  r,
  tone,
}: {
  x1: number
  y1: number
  x2: number
  y2: number
  r: number
  tone: Tone
}) {
  return <path className={`ex-part ex-${tone}`} d={capsule(x1, y1, x2, y2, r)} />
}

function Face({ r, look, parent }: { r: number; look: Look; parent?: boolean }) {
  const shift = look === 'left' ? -r * 0.18 : look === 'right' ? r * 0.18 : 0
  const down = look === 'down' ? r * 0.1 : 0
  const spread = look === 'front' ? r * 0.28 : r * 0.15
  return (
    <>
      <ellipse className="ex-ear" cx={-r * 0.88} cy="1" rx={r * 0.18} ry={r * 0.26} />
      <ellipse className="ex-ear" cx={r * 0.88} cy="1" rx={r * 0.18} ry={r * 0.26} />
      <circle className="ex-skin" r={r} />
      <ellipse className="ex-blush" cx={-r * 0.38} cy={r * 0.26} rx={r * 0.18} ry={r * 0.11} />
      <ellipse className="ex-blush" cx={r * 0.38} cy={r * 0.26} rx={r * 0.18} ry={r * 0.11} />
      {parent ? (
        <path className="ex-parent-hair" d={`M${-r * 0.95} 0C${-r} ${-r} ${r * 0.3} ${-r * 1.2} ${r} ${-r * 0.2}C${r * 0.55} ${-r * 0.85} 0 ${-r * 0.9} ${-r * 0.2} ${-r * 0.55}C${-r * 0.6} ${-r} ${-r * 0.9} ${-r * 0.4} ${-r * 0.95} 0Z`} />
      ) : (
        <path className="ex-baby-hair" d={`M${-2} ${-r * 0.78}c2 ${-r * 0.34} ${r * 0.4} ${-r * 0.28} ${r * 0.22} 2`} />
      )}
      <ellipse className="ex-eye-white" cx={-spread + shift} cy={-1 + down} rx={r * 0.16} ry={r * 0.19} />
      <ellipse className="ex-eye-white" cx={spread + shift} cy={-1 + down} rx={r * 0.16} ry={r * 0.19} />
      <circle className="ex-eye" cx={-spread + shift + (look === 'left' ? -1 : look === 'right' ? 1 : 0)} cy={down} r={r * 0.09} />
      <circle className="ex-eye" cx={spread + shift + (look === 'left' ? -1 : look === 'right' ? 1 : 0)} cy={down} r={r * 0.09} />
      <circle className="ex-eye-light" cx={-spread + shift + 1.3} cy={-2.2 + down} r="1.1" />
      <circle className="ex-eye-light" cx={spread + shift + 1.3} cy={-2.2 + down} r="1.1" />
      <path className="ex-smile" d={`M${-r * 0.18} ${r * 0.32}c${r * 0.1} ${r * 0.12} ${r * 0.26} ${r * 0.12} ${r * 0.36} 0`} />
    </>
  )
}

export function BabyHead(props: { x: number; y: number; look?: Look; rot?: number; r?: number }) {
  const { x, y, look = 'front', rot = 0, r = 23 } = props
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <Face r={r} look={look} />
    </g>
  )
}

export function ParentHead(props: { x: number; y: number; look?: Look; rot?: number }) {
  const { x, y, look = 'front', rot = 0 } = props
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <Face r={17} look={look} parent />
    </g>
  )
}

export function Hand({ x, y, parent = false }: { x: number; y: number; parent?: boolean }) {
  return <circle className={parent ? 'ex-skin' : 'ex-skin'} cx={x} cy={y} r={parent ? 6.2 : 5.6} />
}

export function Foot({ x, y, rot = 0 }: { x: number; y: number; rot?: number }) {
  return <ellipse className="ex-skin" cx={x} cy={y} rx="8.5" ry="4.6" transform={`rotate(${rot} ${x} ${y})`} />
}

export function Shoe({ x, y }: { x: number; y: number }) {
  return <ellipse className="ex-shoe" cx={x} cy={y} rx="10" ry="4.8" />
}

export function Onesie({ x, y, w = 50, h = 36, rot = 0 }: { x: number; y: number; w?: number; h?: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect className="ex-onesie" x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2.2} />
      <path className="ex-collar" d={`M-8 ${-h / 2 + 3}c3 6 13 6 16 0`} />
    </g>
  )
}

export function Sweater({ x, y, rot = 0 }: { x: number; y: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect className="ex-shirt" x="-18" y="-22" width="36" height="44" rx="13" />
      <path className="ex-collar" d="M-7 -18c3 6 11 6 14 0" />
    </g>
  )
}

export function KneelingParent({
  x,
  y,
  face = 'right',
  hand,
}: {
  x: number
  y: number
  face?: 'left' | 'right'
  hand: { x: number; y: number }
}) {
  const dir = face === 'right' ? 1 : -1
  const elbow = { x: (x + dir * 16 + hand.x) / 2, y: (y + 28 + hand.y) / 2 + 6 }
  return (
    <g>
      <Shadow cx={x + dir * 4} rx={32} />
      <Limb x1={x} y1={y + 48} x2={x - dir * 8} y2={y + 74} r={7.5} tone="pants" />
      <Limb x1={x - dir * 8} y1={y + 74} x2={x + dir * 16} y2={y + 82} r={7} tone="pants" />
      <Shoe x={x + dir * 24} y={y + 84} />
      <Sweater x={x} y={y + 32} />
      <Limb x1={x - dir * 14} y1={y + 24} x2={x - dir * 22} y2={y + 48} r={5.5} tone="shirt" />
      <Hand x={x - dir * 24} y={y + 52} parent />
      <Limb x1={x + dir * 14} y1={y + 26} x2={elbow.x} y2={elbow.y} r={5.5} tone="skin" />
      <Limb x1={elbow.x} y1={elbow.y} x2={hand.x} y2={hand.y} r={5.2} tone="skin" />
      <Hand x={hand.x} y={hand.y} parent />
      <ParentHead x={x} y={y} look={face} />
    </g>
  )
}

export function StandingParent({
  x,
  y,
  face = 'right',
  left,
  right,
}: {
  x: number
  y: number
  face?: 'left' | 'right'
  left: { x: number; y: number }
  right: { x: number; y: number }
}) {
  return (
    <g>
      <Shadow cx={x} rx={26} cy={168} />
      <Limb x1={x - 8} y1={y + 58} x2={x - 10} y2={y + 96} r={7} tone="pants" />
      <Limb x1={x + 8} y1={y + 58} x2={x + 11} y2={y + 96} r={7} tone="pants" />
      <Shoe x={x - 12} y={y + 100} />
      <Shoe x={x + 14} y={y + 100} />
      <Sweater x={x} y={y + 38} />
      <Limb x1={x - 14} y1={y + 28} x2={left.x} y2={left.y} r={5.4} tone="skin" />
      <Limb x1={x + 14} y1={y + 28} x2={right.x} y2={right.y} r={5.4} tone="skin" />
      <Hand x={left.x} y={left.y} parent />
      <Hand x={right.x} y={right.y} parent />
      <ParentHead x={x} y={y} look={face} />
    </g>
  )
}

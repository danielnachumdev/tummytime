import type { ReactNode } from 'react'
import type { ExerciseInfographicId } from '../lib/babyExercises'
import './ExerciseInfographic.css'

type Props = {
  id: ExerciseInfographicId
}

function Mat() {
  return <rect className="ex-mat" x="12" y="98" width="156" height="10" rx="5" />
}

function BabyHead({ cx, cy, r = 11 }: { cx: number; cy: number; r?: number }) {
  return (
    <>
      <circle className="ex-baby" cx={cx} cy={cy} r={r} />
      <circle className="ex-eye" cx={cx - 3.4} cy={cy - 1.2} r="1.25" />
      <circle className="ex-eye" cx={cx + 3.4} cy={cy - 1.2} r="1.25" />
      <path className="ex-smile" d={`M${cx - 3.2} ${cy + 3.4}c1.4 1.4 5 1.4 6.4 0`} />
    </>
  )
}

function Parent({
  cx,
  cy,
  kneel = false,
}: {
  cx: number
  cy: number
  kneel?: boolean
}) {
  return (
    <>
      <circle className="ex-parent" cx={cx} cy={cy} r="9" />
      <path className="ex-parent-body" d={`M${cx} ${cy + 9}v${kneel ? 22 : 34}`} />
      <path className="ex-parent-body" d={`M${cx - 14} ${cy + 22}h28`} />
      {kneel ? (
        <path className="ex-parent-body" d={`M${cx} ${cy + 31}l-12 14M${cx} ${cy + 31}h16`} />
      ) : (
        <path className="ex-parent-body" d={`M${cx} ${cy + 43}l-10 16M${cx} ${cy + 43}l12 16`} />
      )}
    </>
  )
}

function Arrow({ d }: { d: string }) {
  return <path className="ex-arrow" d={d} />
}

function Figure({ children }: { children: ReactNode }) {
  return (
    <svg
      className="exercise-figure"
      viewBox="0 0 180 116"
      aria-hidden="true"
      focusable="false"
      direction="ltr"
    >
      <Mat />
      {children}
    </svg>
  )
}

function pose(id: ExerciseInfographicId): ReactNode {
  switch (id) {
    case 'tummyTime':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="86" cy="82" rx="30" ry="12" />
          <BabyHead cx={118} cy={70} />
          <path className="ex-limb" d="M64 86c-12 4-18 12-20 16M78 90c-4 8-2 14 2 16M108 88c10 6 16 12 18 16" />
          <circle className="ex-toy" cx="148" cy="78" r="7" />
          <Parent cx={32} cy={42} kneel />
          <Arrow d="M128 54c10-8 22-8 30 0" />
        </Figure>
      )
    case 'bicycleLegs':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="82" cy="80" rx="28" ry="12" />
          <BabyHead cx={48} cy={72} />
          <path className="ex-limb" d="M104 72c14-12 24-8 28 0M106 86c16 6 26 2 30-6" />
          <Arrow d="M128 54a16 16 0 0 1 8 24" />
          <Parent cx={154} cy={40} kneel />
        </Figure>
      )
    case 'uprightHold':
      return (
        <Figure>
          <Parent cx={58} cy={28} />
          <ellipse className="ex-baby" cx="100" cy="62" rx="12" ry="20" />
          <BabyHead cx={100} cy={36} />
          <path className="ex-limb" d="M90 58h-16M110 58h14M94 82v14M106 82v14" />
          <circle className="ex-toy" cx="142" cy="40" r="6" />
          <Arrow d="M124 28h22" />
        </Figure>
      )
    case 'sideLying':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="92" cy="82" rx="32" ry="11" />
          <BabyHead cx={54} cy={74} />
          <path className="ex-limb" d="M86 72c10-10 22-10 30-2M90 86h22" />
          <circle className="ex-toy" cx="142" cy="72" r="7" />
          <Parent cx={28} cy={46} kneel />
        </Figure>
      )
    case 'reachTummy':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="74" cy="84" rx="28" ry="12" />
          <BabyHead cx={104} cy={70} />
          <path className="ex-limb" d="M58 90c-10 6-14 12-14 16M88 84c18 0 32-12 42-24" />
          <circle className="ex-toy" cx="144" cy="52" r="7" />
          <Arrow d="M122 48c10-2 18 2 22 10" />
        </Figure>
      )
    case 'assistedRoll':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="78" cy="78" rx="26" ry="13" transform="rotate(-28 78 78)" />
          <BabyHead cx={54} cy={58} />
          <path className="ex-limb" d="M70 70c-8-8-8-16-2-20M92 86c10 6 16 10 18 14" />
          <Parent cx={138} cy={36} kneel />
          <path className="ex-parent-body" d="M124 58h-22" />
          <Arrow d="M72 42c18-12 40-8 50 10" />
        </Figure>
      )
    case 'supportedSit':
      return (
        <Figure>
          <Parent cx={36} cy={34} kneel />
          <path className="ex-parent-body" d="M50 56h22" />
          <ellipse className="ex-baby" cx="92" cy="68" rx="16" ry="22" />
          <BabyHead cx={92} cy={40} />
          <path className="ex-limb" d="M78 62h-12M106 62h12M80 88h8M96 88h8" />
          <circle className="ex-toy" cx="136" cy="80" r="7" />
        </Figure>
      )
    case 'pullToSit':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="68" cy="78" rx="26" ry="12" transform="rotate(-18 68 78)" />
          <BabyHead cx={44} cy={62} />
          <path className="ex-limb" d="M86 68c12-10 22-12 30-6" />
          <Parent cx={140} cy={32} kneel />
          <path className="ex-parent-body" d="M126 54h-18" />
          <Arrow d="M78 44c14-14 32-14 44 0" />
        </Figure>
      )
    case 'sitReach':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="70" cy="70" rx="16" ry="22" />
          <BabyHead cx={70} cy={42} />
          <path className="ex-limb" d="M84 64c16 2 28 10 36 18M58 90h10M78 90h10" />
          <circle className="ex-toy" cx="138" cy="84" r="7" />
          <Arrow d="M104 52h28" />
        </Figure>
      )
    case 'tummyPivot':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="92" cy="82" rx="30" ry="12" transform="rotate(16 92 82)" />
          <BabyHead cx={122} cy={66} />
          <path className="ex-limb" d="M70 90c-8 8-10 14-8 18M108 88c8 6 14 10 16 14" />
          <circle className="ex-toy" cx="42" cy="70" r="7" />
          <Arrow d="M108 48a26 26 0 0 0-44 10" />
        </Figure>
      )
    case 'handsKnees':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="86" cy="68" rx="24" ry="12" />
          <BabyHead cx={114} cy={54} />
          <path className="ex-limb" d="M68 76v20M100 76v20M74 64v-10M96 64v-10" />
          <Arrow d="M76 40c10-10 24-10 34 0" />
        </Figure>
      )
    case 'supportedStand':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="78" cy="62" rx="13" ry="22" />
          <BabyHead cx={78} cy={34} />
          <path className="ex-limb" d="M70 84v16M86 84v16M66 58h-8M90 58h8" />
          <Parent cx={132} cy={28} />
          <path className="ex-parent-body" d="M118 50h-26" />
        </Figure>
      )
    case 'crawlToy':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="64" cy="76" rx="24" ry="11" />
          <BabyHead cx={90} cy={62} />
          <path className="ex-limb" d="M50 84v16M78 84v16M86 70h12" />
          <circle className="ex-toy" cx="140" cy="78" r="8" />
          <Arrow d="M108 64h22" />
        </Figure>
      )
    case 'pullToStand':
      return (
        <Figure>
          <rect className="ex-furniture" x="118" y="48" width="36" height="50" rx="5" />
          <ellipse className="ex-baby" cx="82" cy="64" rx="13" ry="20" />
          <BabyHead cx={82} cy={38} />
          <path className="ex-limb" d="M94 58h24M74 84v16M90 84v16" />
          <Arrow d="M70 36c0-12 10-18 20-18" />
        </Figure>
      )
    case 'cruise':
      return (
        <Figure>
          <rect className="ex-furniture" x="28" y="52" width="124" height="18" rx="5" />
          <ellipse className="ex-baby" cx="86" cy="76" rx="12" ry="16" />
          <BabyHead cx={86} cy={52} />
          <path className="ex-limb" d="M78 92v10M94 92v10M74 68h-18" />
          <Arrow d="M108 38h26" />
        </Figure>
      )
    case 'squatPickup':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="86" cy="70" rx="16" ry="14" />
          <BabyHead cx={86} cy={46} />
          <path className="ex-limb" d="M74 80l-8 16M98 80l8 16M86 80v12" />
          <circle className="ex-toy" cx="86" cy="94" r="6" />
          <Arrow d="M112 52c10 10 10 22 0 32" />
        </Figure>
      )
    case 'walkSupport':
      return (
        <Figure>
          <Parent cx={46} cy={26} />
          <ellipse className="ex-baby" cx="104" cy="64" rx="12" ry="20" />
          <BabyHead cx={104} cy={38} />
          <path className="ex-limb" d="M92 56H62M96 84v16M112 84v16" />
          <Arrow d="M128 50h22" />
        </Figure>
      )
    case 'pushPull':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="72" cy="62" rx="12" ry="20" />
          <BabyHead cx={72} cy={36} />
          <path className="ex-limb" d="M64 82v16M80 82v16M84 58h20" />
          <rect className="ex-toy-box" x="108" y="62" width="28" height="22" rx="4" />
          <circle className="ex-wheel" cx="116" cy="88" r="4" />
          <circle className="ex-wheel" cx="128" cy="88" r="4" />
          <Arrow d="M142 52h18" />
        </Figure>
      )
    case 'ballRoll':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="50" cy="68" rx="15" ry="20" />
          <BabyHead cx={50} cy={42} />
          <path className="ex-limb" d="M64 66h20M42 88v12M58 88v12" />
          <circle className="ex-toy" cx="124" cy="84" r="11" />
          <Arrow d="M86 78h22" />
        </Figure>
      )
    case 'climbCushion':
      return (
        <Figure>
          <rect className="ex-cushion" x="96" y="68" width="48" height="26" rx="10" />
          <ellipse className="ex-baby" cx="82" cy="62" rx="14" ry="16" />
          <BabyHead cx={92} cy={40} />
          <path className="ex-limb" d="M72 76l-10 18M94 74l14 10" />
          <Arrow d="M64 40c12-12 30-10 40 4" />
        </Figure>
      )
    case 'kickBall':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="62" cy="58" rx="12" ry="20" />
          <BabyHead cx={62} cy={32} />
          <path className="ex-limb" d="M54 78v18M70 78l14 16" />
          <circle className="ex-toy" cx="122" cy="86" r="10" />
          <Arrow d="M90 76h18" />
        </Figure>
      )
    case 'carryWalk':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="84" cy="58" rx="13" ry="20" />
          <BabyHead cx={84} cy={32} />
          <path className="ex-limb" d="M76 78v18M94 78v18M98 54h16" />
          <rect className="ex-toy-box" x="116" y="46" width="16" height="14" rx="3" />
          <Arrow d="M52 78h-22" />
        </Figure>
      )
    case 'lowStep':
      return (
        <Figure>
          <rect className="ex-furniture" x="86" y="74" width="56" height="20" rx="4" />
          <ellipse className="ex-baby" cx="70" cy="54" rx="12" ry="18" />
          <BabyHead cx={70} cy={30} />
          <path className="ex-limb" d="M62 72v20M78 72l14 10" />
          <Arrow d="M56 38c14-10 34-6 42 10" />
        </Figure>
      )
    case 'danceFreeze':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="90" cy="60" rx="13" ry="20" />
          <BabyHead cx={90} cy={34} />
          <path className="ex-limb" d="M78 52l-16-12M102 52l16-12M82 80v18M98 80v18" />
          <circle className="ex-note" cx="48" cy="36" r="4" />
          <circle className="ex-note" cx="132" cy="30" r="4" />
        </Figure>
      )
    case 'jumpLow':
      return (
        <Figure>
          <rect className="ex-furniture" x="36" y="78" width="44" height="16" rx="4" />
          <ellipse className="ex-baby" cx="108" cy="52" rx="12" ry="18" />
          <BabyHead cx={108} cy={28} />
          <path className="ex-limb" d="M100 68l-10 14M116 68l10 14" />
          <Arrow d="M128 36c10 8 10 20 0 28" />
        </Figure>
      )
    case 'throwBall':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="58" cy="58" rx="12" ry="20" />
          <BabyHead cx={58} cy={32} />
          <path className="ex-limb" d="M50 78v18M66 78v18M70 50l20-10" />
          <circle className="ex-toy" cx="128" cy="34" r="8" />
          <Arrow d="M96 40c12-8 22-6 30 4" />
        </Figure>
      )
    case 'cushionPath':
      return (
        <Figure>
          <rect className="ex-cushion" x="24" y="78" width="34" height="16" rx="7" />
          <rect className="ex-cushion" x="72" y="68" width="34" height="16" rx="7" />
          <rect className="ex-cushion" x="120" y="78" width="34" height="16" rx="7" />
          <ellipse className="ex-baby" cx="90" cy="50" rx="12" ry="16" />
          <BabyHead cx={90} cy={30} />
          <path className="ex-limb" d="M82 66v12M98 66v12" />
          <Arrow d="M48 50h72" />
        </Figure>
      )
    case 'runStop':
      return (
        <Figure>
          <ellipse className="ex-baby" cx="72" cy="56" rx="12" ry="18" />
          <BabyHead cx={78} cy={32} />
          <path className="ex-limb" d="M64 74l-10 20M80 74l16 16M62 50l-16 6" />
          <path className="ex-stop" d="M132 46h12v36h-12z" />
          <Arrow d="M100 50h20" />
        </Figure>
      )
  }
}

export function ExerciseInfographic({ id }: Props) {
  return <figure className="exercise-infographic">{pose(id)}</figure>
}

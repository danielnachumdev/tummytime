import type { ReactNode } from 'react'
import type { ExerciseInfographicId } from '../../lib/babyExercises'
import {
  BabyHead,
  Cart,
  Cushion,
  Foot,
  Hand,
  KneelingParent,
  Limb,
  Mat,
  Motion,
  Note,
  Onesie,
  Scene,
  Shadow,
  Sofa,
  StandingParent,
  Step,
  Toy,
} from './characters'

function SitBaby({
  x,
  y,
  look = 'right',
  reach,
}: {
  x: number
  y: number
  look?: 'left' | 'right' | 'front' | 'down'
  reach?: { x: number; y: number }
}) {
  const hand = reach ?? { x: x + 26, y: y + 24 }
  return (
    <g>
      <Shadow cx={x} rx={30} />
      <Limb x1={x - 10} y1={y + 24} x2={x - 20} y2={y + 46} r={7} tone="skin" />
      <Limb x1={x + 10} y1={y + 24} x2={x + 22} y2={y + 46} r={7} tone="skin" />
      <Foot x={x - 24} y={y + 50} rot={-16} />
      <Foot x={x + 26} y={y + 50} rot={14} />
      <Onesie x={x} y={y + 6} w={40} h={42} />
      <Limb x1={x - 16} y1={y} x2={x - 26} y2={y + 18} r={6} tone="onesie" />
      <Hand x={x - 28} y={y + 22} />
      <Limb x1={x + 16} y1={y} x2={hand.x} y2={hand.y} r={6} tone="skin" />
      <Hand x={hand.x} y={hand.y} />
      <BabyHead x={x} y={y - 26} look={look} />
    </g>
  )
}

function StandBaby({
  x,
  y,
  look = 'right',
  leftHand,
  rightHand,
  leftFoot,
  rightFoot,
}: {
  x: number
  y: number
  look?: 'left' | 'right' | 'front'
  leftHand?: { x: number; y: number }
  rightHand?: { x: number; y: number }
  leftFoot?: { x: number; y: number; rot?: number }
  rightFoot?: { x: number; y: number; rot?: number }
}) {
  const lh = leftHand ?? { x: x - 22, y: y + 16 }
  const rh = rightHand ?? { x: x + 22, y: y + 16 }
  const lf = leftFoot ?? { x: x - 10, y: y + 58 }
  const rf = rightFoot ?? { x: x + 12, y: y + 58 }
  return (
    <g>
      <Shadow cx={(lf.x + rf.x) / 2} rx={26} cy={Math.max(lf.y, rf.y) + 6} />
      <Limb x1={x - 7} y1={y + 24} x2={lf.x} y2={lf.y - 4} r={6.6} tone="skin" />
      <Limb x1={x + 7} y1={y + 24} x2={rf.x} y2={rf.y - 4} r={6.6} tone="skin" />
      <Foot x={lf.x} y={lf.y} rot={lf.rot} />
      <Foot x={rf.x} y={rf.y} rot={rf.rot} />
      <Onesie x={x} y={y + 4} w={38} h={42} />
      <Limb x1={x - 14} y1={y - 4} x2={lh.x} y2={lh.y} r={5.6} tone="skin" />
      <Limb x1={x + 14} y1={y - 4} x2={rh.x} y2={rh.y} r={5.6} tone="skin" />
      <Hand x={lh.x} y={lh.y} />
      <Hand x={rh.x} y={rh.y} />
      <BabyHead x={x} y={y - 26} look={look} r={21} />
    </g>
  )
}

export function renderPose(id: ExerciseInfographicId): ReactNode {
  switch (id) {
    case 'tummyTime':
      return (
        <Scene>
          <Mat x={40} w={286} />
          <KneelingParent x={58} y={88} face="right" hand={{ x: 96, y: 142 }} />
          <Limb x1={150} y1={148} x2={128} y2={160} r={7.2} tone="skin" />
          <Foot x={120} y={162} rot={-24} />
          <Limb x1={168} y1={150} x2={156} y2={162} r={6.8} tone="skin" />
          <Foot x={150} y={164} />
          <Onesie x={176} y={142} w={62} h={30} rot={-10} />
          <Limb x1={198} y1={134} x2={206} y2={154} r={6.4} tone="onesie" />
          <Limb x1={206} y1={154} x2={220} y2={160} r={5.8} tone="skin" />
          <Hand x={226} y={162} />
          <Limb x1={188} y1={136} x2={176} y2={156} r={6.2} tone="skin" />
          <Hand x={170} y={160} />
          <BabyHead x={214} y={108} look="left" rot={-22} />
          <Toy x={268} y={118} />
          <Motion d="M232 82c14-8 30-4 38 8" head="M264 84l12 6-10 6z" />
        </Scene>
      )
    case 'bicycleLegs':
      return (
        <Scene>
          <Mat x={24} w={230} />
          <BabyHead x={68} y={118} look="right" />
          <Onesie x={112} y={136} w={54} h={32} />
          <Limb x1={96} y1={128} x2={82} y2={148} r={5.8} tone="skin" />
          <Hand x={76} y={152} />
          <Limb x1={138} y1={128} x2={162} y2={104} r={6.8} tone="skin" />
          <Limb x1={162} y1={104} x2={184} y2={118} r={6.2} tone="skin" />
          <Foot x={192} y={122} rot={28} />
          <Limb x1={140} y1={146} x2={168} y2={154} r={6.8} tone="skin" />
          <Limb x1={168} y1={154} x2={190} y2={140} r={6.2} tone="skin" />
          <Foot x={198} y={136} rot={-20} />
          <KneelingParent x={268} y={86} face="left" hand={{ x: 198, y: 128 }} />
          <Motion d="M176 80a26 26 0 0 1 4 40" head="M174 120l10 8-12 2z" />
        </Scene>
      )
    case 'uprightHold':
      return (
        <Scene>
          <StandingParent x={118} y={50} face="right" left={{ x: 94, y: 78 }} right={{ x: 164, y: 108 }} />
          <Onesie x={176} y={104} w={38} h={50} />
          <BabyHead x={176} y={66} look="right" />
          <Limb x1={158} y1={96} x2={142} y2={116} r={6} tone="onesie" />
          <Hand x={136} y={120} />
          <Limb x1={194} y1={96} x2={212} y2={114} r={6} tone="onesie" />
          <Hand x={218} y={118} />
          <Limb x1={166} y1={128} x2={160} y2={152} r={6.4} tone="skin" />
          <Limb x1={186} y1={128} x2={194} y2={152} r={6.4} tone="skin" />
          <Foot x={156} y={158} />
          <Foot x={198} y={158} />
          <Toy x={278} y={62} kind="ring" />
          <Motion d="M220 56h40" head="M256 50l12 6-12 6z" />
        </Scene>
      )
    case 'sideLying':
      return (
        <Scene>
          <Mat x={40} w={230} />
          <rect className="ex-towel" x="118" y="128" width="22" height="40" rx="10" />
          <BabyHead x={92} y={112} look="right" rot={18} />
          <Onesie x={128} y={136} w={36} h={48} rot={18} />
          <Limb x1={140} y1={122} x2={168} y2={128} r={6} tone="onesie" />
          <Limb x1={168} y1={128} x2={186} y2={136} r={5.5} tone="skin" />
          <Hand x={192} y={138} />
          <Limb x1={132} y1={148} x2={158} y2={142} r={5.5} tone="skin" />
          <Hand x={164} y={140} />
          <Limb x1={138} y1={156} x2={168} y2={160} r={6.4} tone="skin" />
          <Limb x1={142} y1={162} x2={174} y2={164} r={6} tone="skin" />
          <Foot x={182} y={162} />
          <Toy x={214} y={132} r={11} />
          <KneelingParent x={286} y={86} face="left" hand={{ x: 214, y: 140 }} />
        </Scene>
      )
    case 'reachTummy':
      return (
        <Scene>
          <Mat x={34} w={286} />
          <Limb x1={108} y1={142} x2={90} y2={158} r={7.4} tone="skin" />
          <Hand x={84} y={160} />
          <Limb x1={130} y1={148} x2={122} y2={162} r={7} tone="skin" />
          <Onesie x={138} y={134} w={58} h={32} rot={-6} />
          <Limb x1={160} y1={126} x2={172} y2={150} r={6.5} tone="onesie" />
          <Hand x={176} y={154} />
          <Limb x1={172} y1={120} x2={206} y2={98} r={6.2} tone="skin" />
          <Hand x={212} y={94} />
          <BabyHead x={184} y={100} look="right" rot={-8} />
          <Toy x={274} y={78} />
          <Motion d="M208 72c16-6 32 2 40 14" head="M242 80l12 8-12 4z" />
        </Scene>
      )
    case 'assistedRoll':
      return (
        <Scene>
          <Mat x={28} w={220} />
          <BabyHead x={86} y={112} look="right" rot={-18} />
          <Onesie x={124} y={126} w={50} h={34} rot={-32} />
          <Limb x1={112} y1={108} x2={104} y2={90} r={5.6} tone="skin" />
          <Hand x={100} y={84} />
          <Limb x1={146} y1={138} x2={168} y2={150} r={6.4} tone="skin" />
          <Foot x={176} y={154} rot={14} />
          <Toy x={70} y={74} r={10} />
          <KneelingParent x={236} y={86} face="left" hand={{ x: 148, y: 124 }} />
          <Motion d="M104 76c22-16 50-12 64 8" head="M162 76l12 10-12 4z" />
        </Scene>
      )
    case 'supportedSit':
      return (
        <Scene>
          <KneelingParent x={92} y={78} face="right" hand={{ x: 142, y: 122 }} />
          <Limb x1={78} y1={128} x2={118} y2={156} r={7.5} tone="pants" />
          <Limb x1={108} y1={128} x2={156} y2={156} r={7.5} tone="pants" />
          <SitBaby x={168} y={106} look="right" reach={{ x: 204, y: 126 }} />
          <Toy x={258} y={136} kind="block" />
        </Scene>
      )
    case 'pullToSit':
      return (
        <Scene>
          <Mat x={24} w={200} />
          <BabyHead x={92} y={108} look="right" rot={-28} />
          <Onesie x={118} y={132} w={48} h={34} rot={-36} />
          <Limb x1={132} y1={118} x2={158} y2={108} r={5.6} tone="skin" />
          <Hand x={164} y={104} />
          <Limb x1={108} y1={148} x2={96} y2={162} r={6.4} tone="skin" />
          <Foot x={90} y={166} />
          <KneelingParent x={246} y={84} face="left" hand={{ x: 170, y: 102 }} />
          <Motion d="M108 74c20-16 48-14 64 4" head="M166 70l12 10-12 4z" />
        </Scene>
      )
    case 'sitReach':
      return (
        <Scene>
          <Cushion x={84} y={146} w={72} h={22} />
          <SitBaby x={124} y={104} look="right" reach={{ x: 188, y: 132 }} />
          <Toy x={258} y={134} />
          <Motion d="M168 86h54" head="M218 80l12 6-12 6z" />
        </Scene>
      )
    case 'tummyPivot':
      return (
        <Scene>
          <Mat x={46} w={270} />
          <Toy x={62} y={114} />
          <Onesie x={196} y={132} w={62} h={32} rot={14} />
          <BabyHead x={238} y={98} look="left" rot={12} />
          <Limb x1={168} y1={142} x2={148} y2={158} r={7.2} tone="skin" />
          <Hand x={142} y={160} />
          <Limb x1={210} y1={144} x2={202} y2={160} r={7} tone="skin" />
          <Limb x1={212} y1={120} x2={184} y2={112} r={6} tone="skin" />
          <Hand x={178} y={108} />
          <Motion d="M210 72a42 42 0 0 0-72 18" head="M134 84l-6 12 14-2z" />
        </Scene>
      )
    case 'handsKnees':
      return (
        <Scene>
          <Mat x={52} w={250} />
          <Onesie x={166} y={112} w={54} h={32} rot={-4} />
          <BabyHead x={210} y={86} look="right" />
          <Limb x1={142} y1={124} x2={134} y2={154} r={7} tone="skin" />
          <Foot x={130} y={160} />
          <Limb x1={174} y1={126} x2={182} y2={154} r={7} tone="skin" />
          <Foot x={186} y={160} />
          <Limb x1={194} y1={120} x2={210} y2={152} r={6.2} tone="skin" />
          <Hand x={214} y={156} />
          <Limb x1={174} y1={118} x2={164} y2={152} r={6.2} tone="skin" />
          <Hand x={160} y={156} />
          <Toy x={274} y={120} />
          <Motion d="M146 70c16-14 42-14 58 0" head="M198 62l12 8-4 10z" />
        </Scene>
      )
    case 'supportedStand':
      return (
        <Scene>
          <StandBaby x={140} y={96} look="front" leftHand={{ x: 116, y: 114 }} rightHand={{ x: 168, y: 102 }} />
          <StandingParent x={236} y={48} face="left" left={{ x: 168, y: 100 }} right={{ x: 260, y: 84 }} />
        </Scene>
      )
    case 'crawlToy':
      return (
        <Scene>
          <Mat x={24} w={196} />
          <Onesie x={122} y={118} w={56} h={30} />
          <BabyHead x={162} y={88} look="right" />
          <Limb x1={96} y1={130} x2={84} y2={156} r={7} tone="skin" />
          <Foot x={78} y={162} />
          <Limb x1={124} y1={132} x2={134} y2={156} r={7} tone="skin" />
          <Foot x={138} y={162} />
          <Limb x1={150} y1={124} x2={170} y2={150} r={6.2} tone="skin" />
          <Hand x={176} y={154} />
          <Limb x1={132} y1={126} x2={144} y2={152} r={6.2} tone="skin" />
          <Hand x={148} y={156} />
          <Toy x={274} y={130} r={13} />
          <Motion d="M190 100h52" head="M238 94l12 6-12 6z" />
        </Scene>
      )
    case 'pullToStand':
      return (
        <Scene>
          <Sofa x={210} y={78} w={124} />
          <Onesie x={146} y={110} w={38} h={44} rot={-8} />
          <BabyHead x={138} y={72} look="right" r={21} />
          <Limb x1={162} y1={98} x2={202} y2={110} r={5.8} tone="skin" />
          <Hand x={208} y={112} />
          <Limb x1={136} y1={132} x2={126} y2={158} r={6.4} tone="skin" />
          <Limb x1={154} y1={130} x2={148} y2={142} r={6.4} tone="skin" />
          <Limb x1={148} y1={142} x2={168} y2={158} r={6.4} tone="skin" />
          <Foot x={122} y={164} />
          <Foot x={174} y={164} />
          <Toy x={272} y={100} r={9} kind="block" />
          <Motion d="M112 62c6-18 22-28 40-24" head="M148 34l12 4-8 10z" />
        </Scene>
      )
    case 'cruise':
      return (
        <Scene>
          <Sofa x={30} y={68} w={268} />
          <StandBaby
            x={154}
            y={100}
            look="right"
            leftHand={{ x: 124, y: 110 }}
            rightHand={{ x: 180, y: 106 }}
            leftFoot={{ x: 142, y: 160 }}
            rightFoot={{ x: 174, y: 158, rot: 10 }}
          />
          <Toy x={262} y={106} r={9} />
          <Motion d="M200 56h50" head="M246 50l12 6-12 6z" />
        </Scene>
      )
    case 'squatPickup':
      return (
        <Scene>
          <Onesie x={168} y={108} w={42} h={34} />
          <BabyHead x={168} y={70} look="down" r={21} />
          <Limb x1={152} y1={120} x2={130} y2={140} r={7} tone="skin" />
          <Limb x1={130} y1={140} x2={138} y2={160} r={6.5} tone="skin" />
          <Limb x1={184} y1={120} x2={206} y2={140} r={7} tone="skin" />
          <Limb x1={206} y1={140} x2={198} y2={160} r={6.5} tone="skin" />
          <Foot x={136} y={164} />
          <Foot x={200} y={164} />
          <Limb x1={168} y1={120} x2={168} y2={144} r={5.8} tone="skin" />
          <Hand x={168} y={148} />
          <Toy x={168} y={160} r={10} />
          <Shadow cx={168} rx={32} />
          <Motion d="M212 82c16 14 16 34 0 50" head="M206 128l6 12 10-8z" />
        </Scene>
      )
    case 'walkSupport':
      return (
        <Scene>
          <StandingParent x={92} y={46} face="right" left={{ x: 68, y: 84 }} right={{ x: 146, y: 108 }} />
          <StandBaby
            x={174}
            y={96}
            look="right"
            leftHand={{ x: 146, y: 108 }}
            rightHand={{ x: 198, y: 104 }}
            leftFoot={{ x: 160, y: 158 }}
            rightFoot={{ x: 192, y: 156, rot: 8 }}
          />
          <Motion d="M216 86h46" head="M258 80l12 6-12 6z" />
        </Scene>
      )
    case 'pushPull':
      return (
        <Scene>
          <StandBaby
            x={116}
            y={94}
            look="right"
            leftHand={{ x: 94, y: 110 }}
            rightHand={{ x: 162, y: 104 }}
            leftFoot={{ x: 102, y: 158 }}
            rightFoot={{ x: 136, y: 156, rot: 8 }}
          />
          <Cart x={188} y={130} />
          <Motion d="M262 86h38" head="M296 80l12 6-12 6z" />
        </Scene>
      )
    case 'ballRoll':
      return (
        <Scene>
          <SitBaby x={86} y={108} look="right" reach={{ x: 128, y: 126 }} />
          <Toy x={188} y={144} r={14} />
          <KneelingParent x={292} y={82} face="left" hand={{ x: 222, y: 134 }} />
          <Motion d="M140 126h34" head="M170 120l12 6-12 6z" />
        </Scene>
      )
    case 'climbCushion':
      return (
        <Scene>
          <Cushion x={196} y={132} w={96} h={28} />
          <Onesie x={152} y={106} w={40} h={36} rot={-14} />
          <BabyHead x={164} y={68} look="right" r={21} />
          <Limb x1={172} y1={98} x2={204} y2={120} r={5.8} tone="skin" />
          <Hand x={210} y={124} />
          <Limb x1={138} y1={122} x2={118} y2={158} r={6.6} tone="skin" />
          <Foot x={112} y={164} />
          <Limb x1={160} y1={124} x2={182} y2={140} r={6.2} tone="skin" />
          <Toy x={258} y={112} r={10} kind="block" />
          <Shadow cx={146} rx={32} />
          <Motion d="M114 60c20-18 54-14 72 8" head="M180 60l12 10-12 5z" />
        </Scene>
      )
    case 'kickBall':
      return (
        <Scene>
          <StandBaby
            x={108}
            y={92}
            look="right"
            leftHand={{ x: 86, y: 110 }}
            rightHand={{ x: 134, y: 78 }}
            leftFoot={{ x: 96, y: 158 }}
            rightFoot={{ x: 146, y: 142, rot: 28 }}
          />
          <Toy x={206} y={144} r={16} />
          <Motion d="M156 124h32" head="M184 118l12 6-12 6z" />
        </Scene>
      )
    case 'carryWalk':
      return (
        <Scene>
          <StandBaby
            x={148}
            y={92}
            look="right"
            leftHand={{ x: 126, y: 112 }}
            rightHand={{ x: 182, y: 100 }}
            leftFoot={{ x: 134, y: 158 }}
            rightFoot={{ x: 170, y: 154, rot: 8 }}
          />
          <Toy x={196} y={94} r={10} kind="block" />
          <Motion d="M98 110h-38" head="M64 104l-12 6 12 6z" />
        </Scene>
      )
    case 'lowStep':
      return (
        <Scene>
          <Step x={196} y={138} w={88} />
          <StandingParent x={72} y={48} face="right" left={{ x: 50, y: 86 }} right={{ x: 118, y: 100 }} />
          <StandBaby
            x={148}
            y={90}
            look="right"
            leftHand={{ x: 118, y: 100 }}
            rightHand={{ x: 176, y: 104 }}
            leftFoot={{ x: 134, y: 158 }}
            rightFoot={{ x: 188, y: 138, rot: -4 }}
          />
          <Motion d="M100 48c22-16 54-10 68 12" head="M162 52l12 10-12 5z" />
        </Scene>
      )
    case 'danceFreeze':
      return (
        <Scene>
          <Note x={70} y={52} />
          <Note x={288} y={44} />
          <StandBaby x={176} y={96} look="front" leftHand={{ x: 140, y: 68 }} rightHand={{ x: 212, y: 68 }} />
        </Scene>
      )
    case 'jumpLow':
      return (
        <Scene>
          <Step x={54} y={140} w={80} />
          <Onesie x={194} y={90} w={36} h={40} />
          <BabyHead x={194} y={52} look="front" r={21} />
          <Limb x1={178} y1={80} x2={154} y2={64} r={5.6} tone="skin" />
          <Hand x={148} y={60} />
          <Limb x1={210} y1={80} x2={234} y2={64} r={5.6} tone="skin" />
          <Hand x={240} y={60} />
          <Limb x1={184} y1={110} x2={170} y2={132} r={6.2} tone="skin" />
          <Limb x1={204} y1={110} x2={218} y2={132} r={6.2} tone="skin" />
          <Foot x={166} y={136} />
          <Foot x={222} y={136} />
          <Shadow cx={194} rx={28} cy={168} />
          <Motion d="M248 68c16 12 16 30 0 44" head="M242 108l6 12 10-8z" />
        </Scene>
      )
    case 'throwBall':
      return (
        <Scene>
          <StandBaby x={102} y={92} look="right" leftHand={{ x: 80, y: 112 }} rightHand={{ x: 144, y: 66 }} />
          <Toy x={240} y={50} />
          <Motion d="M160 56c22-16 48-10 64 8" head="M218 56l12 10-12 5z" />
        </Scene>
      )
    case 'cushionPath':
      return (
        <Scene>
          <Cushion x={38} y={146} w={68} h={22} />
          <Cushion x={140} y={132} w={68} h={22} />
          <Cushion x={242} y={146} w={68} h={22} />
          <StandBaby
            x={174}
            y={86}
            look="right"
            leftHand={{ x: 150, y: 102 }}
            rightHand={{ x: 200, y: 76 }}
            leftFoot={{ x: 158, y: 136 }}
            rightFoot={{ x: 190, y: 132 }}
          />
          <Motion d="M72 82h164" head="M232 76l12 6-12 6z" />
        </Scene>
      )
    case 'runStop':
      return (
        <Scene>
          <Cushion x={272} y={144} w={62} h={22} />
          <Onesie x={128} y={102} w={38} h={40} rot={10} />
          <BabyHead x={138} y={64} look="right" rot={6} r={21} />
          <Limb x1={114} y1={94} x2={90} y2={106} r={5.6} tone="skin" />
          <Hand x={84} y={110} />
          <Limb x1={144} y1={92} x2={168} y2={78} r={5.6} tone="skin" />
          <Hand x={174} y={74} />
          <Limb x1={118} y1={122} x2={100} y2={156} r={6.4} tone="skin" />
          <Limb x1={138} y1={122} x2={162} y2={154} r={6.4} tone="skin" />
          <Foot x={94} y={160} rot={-12} />
          <Foot x={168} y={158} rot={14} />
          <Shadow cx={134} rx={30} />
          <Motion d="M192 88h50" head="M238 82l12 6-12 6z" />
        </Scene>
      )
  }
}

import { crownBand, crownPoint } from '../rig/headgear.ts'
import { paired } from '../rig/armor.ts'
import { at } from '../rig/hands.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x:50, y:49, angle:-6 }
export const crownguard: ItemRig = { category:'completed', parts:[
    {...pose, svg:paired(at(19,-2,0,crownPoint(33,7,4))) + at(0,10,0,crownBand(35,12,10)) +
        paired(at(30,14,0,crownPoint(42,9,10))) + at(0,22,0,crownPoint(58,16,0)) +
        `<path d="M-15 17L0 -5 15 17 0 37Z" fill="url(#gold)" stroke="#431322" stroke-width="3"/>`},
    {...pose,svg:at(0,16,0,core('#00ee78',11)) + gleam(-33,-12,7)},
] }

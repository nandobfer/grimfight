import { paired } from '../rig/armor.ts'
import { at } from '../rig/hands.ts'
import { guardFlap, heartGem } from '../rig/protection.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:49,angle:-5}
export const steadfastheart: ItemRig = { category:'completed', parts:[
    {...pose,svg:heartGem(34,35,17) + paired(at(0,31,0,guardFlap(46,39,26,43)))},
    {...pose,svg:gleam(-16,-20,10) + gleam(28,13,5)},
] }

import { collar, paired } from '../rig/armor.ts'
import { at } from '../rig/hands.ts'
import { protectionPlate, shieldEmblem } from '../rig/protection.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:50,angle:5}
export const protectorsvow: ItemRig = { category:'completed', parts:[
    {...pose,svg:at(0,-27,0,protectionPlate(40,68,14,26,'steel')) +
        at(0,-24,0,protectionPlate(34,60,18,21,'frost')) +
        paired(`<path d="M36 -26L25 14 0 34 19 7 17 -6Z" fill="#0b318d"/>`) +
        at(0,-34,0,collar(30,22,11,'silver')) + at(0,-13,0,shieldEmblem(21,40,6))},
    {...pose,svg:gleam(-24,-23,8) + gleam(-6,-8,5)},
] }

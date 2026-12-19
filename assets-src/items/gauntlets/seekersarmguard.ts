import { at } from '../rig/hands.ts'
import { cuff, plate } from '../rig/gauntlets.ts'
import { jewel } from '../rig/settings.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const body = cuff(15,26,79,'frost','gold') + at(0,7,0,plate(15,45,'marine')) +
    `<path d="M-21 69L0 36 21 69 0 54Z" fill="url(#gold)" stroke="#482029" stroke-width="2"/>` +
    at(0,37,0,jewel(8,12,'frost','gold'))
const pose = {x:76,y:21,angle:43,scale:.88}
export const seekersarmguard: ItemRig = {category:'artifact',parts:[{...pose,svg:body},{...pose,svg:gleam(-7,31,9)}]}

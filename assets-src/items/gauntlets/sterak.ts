import { at, palm } from '../rig/hands.ts'
import { claw, cuff, plate } from '../rig/gauntlets.ts'
import { energyArc } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const talons = [[-22,-38,-24,33,28],[-4,-43,-7,32,29],[14,-38,10,28,24],[27,-26,29,23,17]]
const body = palm(60,40,20,'ruby') + cuff(22,31,22,'obsidian','steel') +
    talons.map(([x,y,a,l,h])=>at(x,y,a,claw(l,h)+plate(10,16,'obsidian'))).join('') +
    at(-28,-11,-72,claw(20,18)) + at(0,-29,4,plate(31,19,'obsidian')) +
    at(-3,-13,6,plate(29,17,'obsidian'))
const pose = {x:33,y:61,angle:48,scale:.81}
export const sterak: ItemRig = {category:'completed',parts:[{...pose,svg:body},
    {...pose,svg:energyArc('M-27 -29L-3 -21 25 -27 M-26 -13L-5 -5 20 -10 M-15 -46L-11 -29 M6 -44L5 -30','#ff0821',4)}]}

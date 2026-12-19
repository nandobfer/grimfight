import { at, palm } from '../rig/hands.ts'
import { cuff, plate } from '../rig/gauntlets.ts'
import { facet } from '../rig/crystals.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const gem = facet('M0 -9L8 -3 6 6 0 10 -7 5 -8 -4Z','M0 -9L-8 -4 -6 4 -3 -3Z','M-6 4L3 -3 8 -3 0 10Z','amethyst','#ff00a8')
const knuckles = [[-30,-40,-9],[-10,-46,-3],[11,-44,4],[30,-36,12]]
const body = palm(70,37,21,'gold') + cuff(22,27,18,'gold','gold') +
    at(0,-15,0,plate(31,19,'gold')) + at(-31,-16,-33,plate(12,23,'gold')) +
    knuckles.map(([x,y,a])=>at(x,y,a,plate(11,27,'gold')+at(0,7,0,gem))).join('')
const pose = {x:46,y:64,angle:12}
export const jeweledgauntlet: ItemRig = {category:'completed',parts:[{...pose,svg:body},{...pose,svg:gleam(-15,-44,11)+gleam(28,-33,6)}]}

import { forged } from '../rig/blades.ts'
import { facet } from '../rig/crystals.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import { bezel } from '../rig/mounts.ts'
import { fang, socket, vein } from '../rig/organicBlades.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x:65, y:35, angle:-131, scale:1.02 }
const blade = fang('steel',23,[-5,-65],[[29,-26],[15,-38]], [[-2,-22],[4,-33]], [[9,-14],[12,-32]])
const guard = forged('gold','M-31 -5L-11 -12 -4 -23 4 -13 19 -16 36 -9 15 -5 8 14 -6 22 -18 5Z',
    'M-4 -23L4 -13 19 -16 35 -9 15 -12 1 -7Z','M-30 -5L-8 -5 -6 22 -18 5Z','')
const emerald = facet('M-12 0L0 -14 12 0 0 14Z','M-11 0L0 -13 -5 0 0 10Z',
    'M-5 0L0 -13 11 0 0 12Z','marine','#50fa05')
const body = blade + vein('M11 -17L8 -33 1 -47','#5afee9',3,1) + at(0,-16,0,socket(21,5,7,'gold')) +
    guard + bezel(14,4,'gold',1) + emerald

export const prowlersclaw: ItemRig = { category:'artifact', parts:[
    { ...pose, svg:body },
    { ...pose, svg:gleam(16,-29,9) + gleam(12,6,4) },
] }

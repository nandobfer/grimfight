import { facet } from '../rig/crystals.ts'
import { halo } from '../rig/energy.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import { barbs, fang, socket, vein } from '../rig/organicBlades.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x:67, y:66, angle:-45 }
const tooth = fang('gold',20,[1,-81],[[16,-34],[-13,-39]], [[-30,-28],[-14,-54]], [[-13,-31],[-10,-49]])
const root = facet('M-17 0L-6 -11 11 -7 19 6 11 21 -3 30 -16 16Z',
    'M-16 1L-6 -10 11 -6 -5 1 -3 25Z','M-5 1L11 -6 16 6 -3 26Z','amethyst','#fa098d')
const body = barbs([-17,-15,-38,18,14,4],[-15,-34,-32,16,11,4]) + tooth +
    vein('M2 -11 Q-9 -33 -6 -59','#ffda53',3,.74) + root + at(0,-6,0,socket(19,6,5,'gold'))

export const nashor: ItemRig = { category:'completed', parts:[
    { ...pose, svg:body },
    { ...pose, svg:at(0,9,0,halo('#ff008c',16,.43)) + gleam(-4,3,12) + gleam(1,-33,8) },
] }

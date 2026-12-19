import { at } from '../rig/hands.ts'
import { concentricPlate, crescentRim } from '../rig/protection.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:50,angle:10}
export const evenshroud: ItemRig = { category:'completed', parts:[
    {...pose,svg:at(2,11,0,concentricPlate(37,.82,6,'steel')) +
        at(1,2,0,concentricPlate(35,.83,7,'steel')) +
        at(0,-9,0,concentricPlate(28,.78,6,'silver')) +
        `<ellipse cy="-11" rx="17" ry="12" fill="url(#marine)"/>` +
        at(0,4,0,crescentRim(38,40,6))},
    {...pose,svg:energyArc('M-32 -18Q-20 6 23 -2','#38deff',2) + gleam(-15,-24,7)},
] }

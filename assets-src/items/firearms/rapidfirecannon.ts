import { barrel, energyChamber, mechanicalPlate, muzzle, retainingRing } from '../rig/firearms.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

function tube(y: number, length: number) {
    return `<g transform="translate(-20 ${y})">${barrel(length,4,5,'steel')}
        <path d="M0 3L${length} 4" stroke="#ff523e" stroke-width="1.7"/>
        <g transform="translate(${length} 0)">${muzzle(3.8,5.6,1.8,'silver')}</g></g>`
}

const body = tube(-14,60) + tube(14,60) + tube(0,72)
    + retainingRing(22,21,6,'steel') + retainingRing(-10,22,8,'gold')
    + mechanicalPlate('M-49 -10L-35 -20 -12 -25 -18 -11 -12 0 -17 10 -12 25 -38 19 -52 7Z','ruby',[[-39,-12],[-40,11]])
    + energyChamber(-30,0,18,'steel','#ff0827')
const pose = { x:50, y:50, angle:-48, scale:.91 }
export const rapidfirecannon: ItemRig = { category:'artifact', parts:[
    { ...pose, svg:body },
    { ...pose, svg:energyArc('M-18 -10L-3 -13M-18 10L-3 13','#ff202b',3) + gleam(-33,-4,9) },
] }

import { forged } from '../rig/blades.ts'
import { barrel, mechanicalPlate, energyChamber } from '../rig/firearms.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const blade = forged('silver','M-18 -5L20 -15 17 -21 58 -13 36 9 12 15 17 8 -9 14Z',
    'M-6 10L28 0 58 -13 35 7 16 12 22 5Z','M-14 -4L26 -13 21 -18 55 -13 19 2 -10 9Z','')
const trigger = `<path d="M-34 4Q-27 40 -6 16L-2 8M-24 5Q-24 16 -16 16" stroke="#130926" stroke-width="8" fill="none"/>
    <path d="M-34 4Q-27 40 -6 16L-2 8M-24 5Q-24 16 -16 16" stroke="url(#silver)" stroke-width="4" fill="none"/>`
const body = trigger + mechanicalPlate('M-49 -7L-28 -5 -34 14 -29 32 -49 34 -45 17Z','steel',[[-40,27]])
    + `<g transform="translate(-45 -10)">${barrel(51,8,6,'steel')}</g>` + blade
    + mechanicalPlate('M-51 -16L-37 -22 -18 -15 -7 -24 -11 -4 -2 10 -32 6 -47 2Z','obsidian',[[-42,-9]])
    + energyChamber(-21,-5,11,'silver','#00faff')
const pose = { x:52, y:46, angle:-27, scale:.94 }
export const hextechgunblade: ItemRig = { category:'completed', parts:[
    { ...pose, svg:body },
    { ...pose, svg:energyArc('M-39 -2L-21 -5 -6 -5 1 -10 10 -5 21 -10 42 -12','#00eaff',4) + gleam(-22,-6,7) },
] }

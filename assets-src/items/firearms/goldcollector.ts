import { barrel, mechanicalPlate, muzzle, retainingRing } from '../rig/firearms.ts'
import { engraving } from '../rig/ornaments.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const body = mechanicalPlate('M-52 -9L-33 -17 -18 -9 -20 14 -41 22 -37 9Z','gold',[[-34,0]])
    + `<g transform="translate(-34 0)">${barrel(57,13,26,'obsidian')}</g>`
    + retainingRing(-30,17,8,'gold')
    + mechanicalPlate('M-21 -13L-30 -27 -10 -20 6 -32 3 -17 11 -8 -5 9 -19 16Z','gold',[[-11,-12]])
    + engraving('M-33 11Q-4 -11 -6 1C-10 13 -21 2 -8 -3L11 -10M-11 16Q1 14 6 4','url(#gold)',5)
    + retainingRing(7,26,11,'gold')
    + `<g transform="translate(27 0)">${muzzle(19,28,6,'gold')}</g>`

export const goldcollector: ItemRig = { category:'artifact', parts:[
    { x:52, y:53, angle:-36, scale:.94, svg:body },
    { svg:gleam(50,28,9) },
] }

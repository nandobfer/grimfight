import { breastplate, paired, strap } from '../rig/armor.ts'
import { scaleMail } from '../rig/armorDetails.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

export const vest: ItemRig = { category:'component', parts:[
    {x:50,y:51,angle:10,svg:
        at(0,5,0,breastplate(31,21,54,14,5,3,'steel')) +
        at(0,-11,0,scaleMail(4,4,13,'steel')) +
        paired(at(19,0,0,strap('M10 -30 Q-5 -43 0 -9',14,-15,'gold'))) +
        '<path d="M-22 29Q0 39 22 29" stroke="#a4dbff" fill="none" stroke-width="3"/>'},
    {svg:gleam(38,51,7)},
] }

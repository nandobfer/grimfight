import { breastplate, paired, pauldron } from '../rig/armor.ts'
import { leafPlate } from '../rig/armorDetails.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

export const warmog: ItemRig = { category:'completed', parts:[
    {x:50,y:50,angle:6,svg:breastplate(24,18,52,19,5,2,'gold') +
        paired(at(10,-18,8,pauldron(27,27,17,true,'gold')) + at(14,12,164,leafPlate(11,24,2)) +
            at(8,13,72,leafPlate(12,33,-5)) + at(4,4,39,leafPlate(13,47,4))) +
        at(0,8,180,leafPlate(12,35,0)) +
        '<path d="M-22 -13Q-18 4 0 21Q18 4 22 -13L0 1Z" fill="url(#gold)" stroke="#492305" stroke-width="3"/><path d="M0 -14L8 0 0 11 -8 0Z" fill="#ffe554"/>'},
    {svg:gleam(46,48,9)},
] }

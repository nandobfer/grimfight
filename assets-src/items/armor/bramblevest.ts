import { breastplate, collar, paired, pauldron } from '../rig/armor.ts'
import { thorn } from '../rig/armorDetails.ts'
import { plate } from '../rig/gauntlets.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

export const bramblevest: ItemRig = { category:'completed', parts:[
    {x:51,y:51,angle:-7,scale:.87,svg:
        breastplate(24,22,62,9,6,-3,'ruby') +
        paired(at(15,-22,6,pauldron(15,18,8,true,'ruby')) +
            at(23,-18,18,thorn(23,13,5)) + at(29,-6,56,thorn(21,15,6)) + at(26,9,84,thorn(16,12,4))) +
        at(0,-29,0,collar(15,10,6,'gold')) + at(0,17,0,plate(24,18,'ruby')) +
        paired('<path d="M0 -8L23 -15 20 5 0 19Z" fill="url(#ruby)" stroke="#390622" stroke-width="3"/><path d="M0 -8L23 -15 8 -5Z" fill="#ffbd67"/>')},
    {svg:gleam(27,39,8)},
] }

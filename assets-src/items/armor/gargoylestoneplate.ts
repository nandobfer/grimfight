import { breastplate, paired, pauldron } from '../rig/armor.ts'
import { facet } from '../rig/crystals.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const chevron = facet('M-28 -13L0 0 28 -13 21 5 0 23 -21 5Z','M-28 -13L0 0 28 -13 0 7Z',
    'M0 7L28 -13 21 5 0 23Z','silver','#79757c')
export const gargoylestoneplate: ItemRig = { category:'completed', parts:[
    {x:49,y:50,angle:3,scale:.94,svg:breastplate(30,14,44,15,18,0,'steel') +
        paired(at(12,-26,0,pauldron(34,33,11,false,'silver')) +
            facet('M13 -26L33 -37 46 -21 36 -5 20 -7Z','M13 -26L33 -37 26 -17Z','M33 -37L46 -21 36 -5 26 -17Z','silver','#aaa191')) +
        at(0,17,0,chevron) + at(0,1,0,chevron) + at(0,-15,0,chevron)},
    {svg:gleam(20,20,8)},
] }

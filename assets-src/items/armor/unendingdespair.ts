import { paired, pauldron } from '../rig/armor.ts'
import { coldFlame } from '../rig/armorDetails.ts'
import { at } from '../rig/hands.ts'
import { halo } from '../rig/energy.ts'
import { facet } from '../rig/crystals.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:50,angle:5}
export const unendingdespair: ItemRig = { category:'artifact', parts:[
    {...pose,svg:paired(at(15,-21,12,pauldron(25,17,20,false,'obsidian')) +
        facet('M8 -36L40 -8 26 -10 33 14 22 9 19 36 4 42 14 23 7 25 22 0 7 -8 16 -9Z',
            'M8 -36L40 -8 18 -20Z','M16 -9L22 0 7 25 26 3Z','obsidian','#7553da') +
        '<path d="M7 -8L22 0 11 17 27 -1Z M5 41L18 19 15 32Z" fill="#68caff"/><path d="M30 -10L34 15 23 6 19 35 13 37 22 2Z" fill="#876bdb"/>')},
    {...pose,svg:at(0,6,0,halo('#005aff',14,.7)+coldFlame(31))},
] }

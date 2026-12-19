import { at } from '../rig/hands.ts'
import { paired, collar } from '../rig/armor.ts'
import { core } from '../rig/cores.ts'
import { panel, fold, hem } from '../rig/textiles.ts'
import { clasp, flame } from '../rig/textileDetails.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:50,angle:-5}
const border = 'M-36 23 Q-3 49 36 24'
export const sunfire: ItemRig = {category:'completed',parts:[
    {...pose,svg:panel(`${border} L29 -8 41 -15 28 -31 10 -39 -11 -39 -31 -28 -41 -12 -29 -8Z`,
        '#b83208','M-26 -16L-12 34 4 -11 15 33 26 -17Z') +
        paired(at(7,-13,0,fold(15,44,8,-6,'#ff9521','#660f16')) +
            hem('M10 -34L26 -28 39 -14 16 -10','url(#gold)',6)) +
        at(0,-34,0,collar(16,8,6,'gold')) + at(0,-13,0,clasp(15,10)) +
        hem(border,'#ff6900',9) + hem(border,'#ffef51',4)},
    {...pose,svg:at(0,-13,0,core('#ffae00',10)) +
        at(-34,26,-9,flame(31,-4)) + at(-16,34,0,flame(20,9)) + at(0,39,0,flame(26,8)) +
        at(16,35,0,flame(21,6)) + at(31,27,0,flame(33,4))},
]}

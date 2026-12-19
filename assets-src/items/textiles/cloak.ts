import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import { panel, fold, hem } from '../rig/textiles.ts'
import { clasp } from '../rig/textileDetails.ts'
import type { ItemRig } from '../rig/types.ts'

const scallops = 'M-39 20 Q-29 11 -21 32 Q-7 23 6 39 Q18 25 28 29 Q27 17 40 14'
export const cloak: ItemRig = {category:'component', parts:[
    {x:50,y:49,angle:9,svg:
        panel(`${scallops} Q24 -6 13 -33 Q-4 -45 -18 -26 Q-16 -6 -39 20Z`, '#bcb0ed', 'M-38 19Q-17 1 -16 -22L-21 30Q-30 14 -38 19') +
        at(-5,-27,0,fold(-16,57,8,4,'#fffaff','#68548d') + fold(11,64,12,-7,'#fffef4','#7a6eb9') + fold(32,54,10,-6,'#fffdf6','#7663a1')) +
        hem(scallops,'url(#gold)',4) + hem('M-22 -21Q-19 -37 0 -31L16 -40 20 -31 0 -21Z','url(#gold)',7) +
        at(-4,-27,0,clasp(10) + '<circle r="6" fill="url(#gold)"/>')},
    {svg:gleam(46,16,8)},
]}

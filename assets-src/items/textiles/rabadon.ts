import { at } from '../rig/hands.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import { panel, fold, hem } from '../rig/textiles.ts'
import { stitches } from '../rig/textileDetails.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:51,angle:-10}
const brim = 'M-42 24 Q-14 5 11 13 Q32 22 42 12'
export const rabadon: ItemRig = {category:'completed',parts:[
    {...pose,svg:panel(`${brim} Q32 38 -12 33 Q-37 34 -42 24Z`,'#471078','M-37 24Q6 15 39 15 Q10 38 -37 24') +
        panel('M-42 24Q-33 13 -23 10L-12 -23Q-4 -52 18 -29L32 -20 26 -6 18 -18 7 -18 23 10 42 12Q34 25 3 18Q-14 13 -42 24Z',
            'url(#amethyst)','M-7 -27L19 -23 26 -7 16 -16 7 -17 22 10 3 7Z') +
        at(-5,-28,0,fold(-9,36,6,-5,'#ffa8ff','#6f13a3')) +
        hem('M-21 5 Q-8 -4 21 6','#240829',11) + stitches('M-9 -24L-17 2','#ffbf72') + hem(brim,'#cb6aff',3)},
    {...pose,svg:energyArc('M-18 5L-10 0 -5 6 2 -2 9 7 16 4','#16caff',4)+gleam(-4,4,7)},
]}

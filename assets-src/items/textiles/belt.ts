import { at } from '../rig/hands.ts'
import { strap } from '../rig/armor.ts'
import { gleam } from '../rig/lighting.ts'
import { band, hem } from '../rig/textiles.ts'
import { buckle, eyelet, stitches } from '../rig/textileDetails.ts'
import type { ItemRig } from '../rig/types.ts'

export const belt: ItemRig = {category:'component',parts:[
    {x:50,y:50,angle:-19,svg:
        at(0,-19,0,band(39,-15,17,0,'leather') + hem('M-39 0Q0 -30 39 0','#efa556',3) +
            band(39,14,29,1,'leather') + hem('M-39 1Q0 29 39 1','#ffb569',3) +
            stitches('M-36 25Q0 50 37 25','#ffc292')) +
        at(-32,0,0,eyelet(4)) + at(-19,5,0,eyelet(4)) +
        at(30,-1,-10,strap('M0 -12V16',9,8,'gold')) + at(7,9,0,buckle(15,17))},
    {svg:gleam(38,46,8)},
]}

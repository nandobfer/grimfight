import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import { panel, band, hem } from '../rig/textiles.ts'
import type { ItemRig } from '../rig/types.ts'

export const quicksilver: ItemRig = {category:'completed',parts:[
    {x:50,y:49,angle:-24,svg:
        at(0,-15,0,band(36,-16,14,4,'marine')) +
        panel('M-35 -13 Q-21 21 34 -15 Q16 18 -21 33 L-15 20 -38 25 Q-21 6 -35 -13',
            'url(#marine)','M-26 -1L8 7 -32 22Q-20 11 -26 -1') +
        at(0,-15,0,band(36,22,20,9,'marine')) +
        hem('M-35 -15 Q0 29 36 -15 M-34 5 Q0 45 36 -5','url(#silver)',5) +
        hem('M-30 -10 Q-12 6 7 4','#62fff0',3) +
        panel('M27 0 Q19 27 -9 42 L-3 30 -22 32 Q2 22 8 10Z','url(#marine)','M27 0 Q19 27 -9 42L9 16Z') +
        hem('M-20 31Q8 24 16 4','url(#silver)',3) +
        panel('M14 1L31 -19 40 -5 20 18Z','url(#silver)','M20 18L30 -9 39 -5Z') +
        '<path d="M20 1L30 -11 33 -4 22 9Z" fill="#00efff"/>'},
    {svg:gleam(72,26,9)},
]}

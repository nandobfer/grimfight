import { at, palm } from '../rig/hands.ts'
import { halo } from '../rig/energy.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const digits = [[-22,-43,6],[-7,-49,2],[8,-46,-3],[22,-38,-7]]
const body = `<path fill="url(#gold)" d="M-19 -9L-27 29 -14 22 -11 40 0 24 9 36 19 14 26 22 16 -9Z"/>` +
    palm(53,43,17,'gold') + digits.map(([x,y,a])=>at(x,y,a,
        `<path d="M-8 0V-17 Q-6 -24 6 -20 L8 -16 7 1 Q0 10 -8 0Z" fill="#ffb014" stroke="#812708" stroke-width="3"/>
         <path fill="#ffffae" d="M-6 0V-17L5 -19 -1 -12Z"/>`)).join('') +
    `<path d="M-17 2 Q-36 -14 -31 -35 L-22 -44 5 -39 Q12 -27 -10 -26 L-4 -17Z" fill="url(#gold)" stroke="#912909" stroke-width="4"/>
     <path d="M-29 -20L-29 -34 -22 -42 4 -38 -19 -35Z M-13 5L11 0 -6 25Z" fill="#fffea4"/>`
const pose = {x:51,y:62,angle:0,scale:.79}
export const handofjustice: ItemRig = {category:'completed',parts:[{...pose,svg:`<g transform="scale(.89 1)">${body}</g>`},{...pose,svg:halo('#ff9600',32,.36)+gleam(-12,-4,14)}]}

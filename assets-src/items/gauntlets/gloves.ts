import { at, finger, palm } from '../rig/hands.ts'
import { cuff } from '../rig/gauntlets.ts'
import { mechanicalPlate } from '../rig/firearms.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const digits = [[-21,-28,-9,25],[-7,-30,-3,30],[7,-28,3,27],[21,-25,8,21]]
const body = digits.map(([x,y,a,l])=>at(x,y,a,finger(l,7,21,'leather','#ffc782'))).join('') +
    palm(55,31,18,'leather') + at(-16,-9,-61,finger(26,8,29,'leather','#ffd59c')) +
    mechanicalPlate('M-29 -34 Q0 -40 28 -30 L26 -18 Q0 -26 -28 -20Z','steel',[[-21,-28],[-7,-30],[7,-29],[20,-26]]) +
    cuff(20,24,17,'leather','steel')
const pose = {x:40,y:65,angle:34}
export const gloves: ItemRig = {category:'component',parts:[{...pose,svg:body},{...pose,svg:gleam(-17,-34,8)}]}

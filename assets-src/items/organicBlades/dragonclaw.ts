import { scaleMail } from '../rig/armorDetails.ts'
import { at } from '../rig/hands.ts'
import { gleam } from '../rig/lighting.ts'
import { barbs, fang, ring, socket, vein } from '../rig/organicBlades.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 65, y: 40, angle: -130, scale: .89 }
const horn = fang('amethyst', 21, [-13,-63], [[58,-14],[51,-65]], [[8,-16],[20,-47]], [[29,-12],[30,-53]])
const body = at(0,20,0,ring(11,6,.95)) + barbs([29,-16,52,20,16,-6],[32,-37,35,17,13,-7]) + horn +
    vein('M12 -6 Q42 -33 5 -59','#77eaff',3,.9) + at(1,-10,8,scaleMail(2,3,13,'marine')) +
    at(0,2,0,socket(18,4,6,'gold'))

export const dragonclaw: ItemRig = { category:'completed', parts:[
    { ...pose, svg:body },
    { ...pose, svg:gleam(37,-35,9) + gleam(13,-9,6) + gleam(12,24,5) },
] }

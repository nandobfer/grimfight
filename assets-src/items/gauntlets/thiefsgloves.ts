import { at, finger, palm } from '../rig/hands.ts'
import { cuff } from '../rig/gauntlets.ts'
import { engraving } from '../rig/ornaments.ts'
import { halo } from '../rig/energy.ts'
import type { ItemRig } from '../rig/types.ts'

const digits = [[-16,-27,-22,36],[-5,-29,-4,43],[6,-28,14,38],[17,-24,35,30],[-14,-9,-72,32]]
const body = palm(43,30,13,'obsidian') + digits.map(([x,y,a,l])=>
    at(x,y,a,finger(l,5.7,5,'obsidian','#fff0ff') + `<path d="M-3 0V-${l-2}" fill="none" stroke="#cb8aff" stroke-width="3" stroke-dasharray="8 3"/>`)).join('') +
    engraving('M-16 -26L-6 -9 -5 -27 2 -11 8 -26 9 -10 18 -23','#ba63ff',2.2) +
    cuff(15,20,14,'obsidian','amethyst')
const pose = {x:37,y:70,angle:25,scale:.87}
export const thiefsgloves: ItemRig = {category:'completed',parts:[{...pose,svg:body},{...pose,svg:at(0,-14,0,halo('#bd50ff',16,.24))}]}

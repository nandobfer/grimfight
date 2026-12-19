import { breastplate, collar, paired } from '../rig/armor.ts'
import { scaleMail } from '../rig/armorDetails.ts'
import { at } from '../rig/hands.ts'
import { energyArc } from '../rig/lighting.ts'
import { engraving } from '../rig/ornaments.ts'
import { halo } from '../rig/energy.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = {x:50,y:51,angle:-9}
export const spiritvisage: ItemRig = { category:'completed', parts:[
    {...pose,svg:at(0,10,0,breastplate(22,15,52,17,5,0,'obsidian')) +
        at(0,-3,0,scaleMail(4,3,13,'obsidian')) +
        paired(engraving('M21 0L15 31 2 40','#72b9cb',3)) +
        paired('<path d="M0 0Q18 -18 23 -40L31 -29 25 -12 34 -5 0 12Z" fill="url(#obsidian)" stroke="#070818" stroke-width="3"/>' +
            engraving('M26 -26L21 -14 27 -15 15 -4','#67ffae',4)) +
        at(0,-35,0,collar(22,33,5,'steel')) + '<path d="M-10 5L0 0 10 5 0 38Z" fill="#071f23"/>'},
    {...pose,svg:at(0,-24,0,halo('#0cff91',15,.45)) + energyArc('M-4 -10Q7 -18 0 -24T2 -41','#10ff9c',4) +
        energyArc('M0 31V8L8 15 0 23 -8 14','#0bff90',2.5)},
] }

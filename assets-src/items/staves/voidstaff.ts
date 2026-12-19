import { shaft } from '../rig/staves.ts'
import { brokenRing } from '../rig/staffHeads.ts'
import { energyArc } from '../rig/lighting.ts'
import { engraving } from '../rig/ornaments.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 50, y: 51, angle: -42, scale: .94 }
export const voidstaff: ItemRig = {
    category: 'completed',
    parts: [
        { ...pose, svg: shaft(57, 15, 'obsidian', 12) + engraving('M-5 14L3 19 -3 24 4 29', '#ecadff', 3.5) },
        { ...pose, svg: brokenRing('obsidian') },
        { ...pose, svg: energyArc('M13 -31C-3 -51 -23 -22 -2 -16C16 -11 23 -34 6 -36C-6 -38 -11 -22 1 -22Q9 -22 4 -29', '#cc31ff', 3.8) },
    ],
}

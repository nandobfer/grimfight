import { shaft } from '../rig/staves.ts'
import { wings } from '../rig/staffHeads.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 49, y: 53, angle: 40, scale: .88 }
export const archangelstaff: ItemRig = {
    category: 'completed',
    parts: [
        { ...pose, svg: shaft(60, 12, 'gold', 13) },
        { ...pose, svg: wings(31, 22) },
        { ...pose, svg: gleam(-4, -27, 12) + gleam(-22, -29, 6) },
    ],
}

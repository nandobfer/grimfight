import { prism } from '../rig/crystals.ts'
import { electrode } from '../rig/mounts.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 50, y: 50, angle: 38 }
const contacts = electrode(32, 'gold') + `<g transform="rotate(180)">${electrode(30, 'gold')}</g>`

export const ionicspark: ItemRig = {
    category: 'completed',
    parts: [
        { ...pose, svg: prism(14, 24, 9, 'amethyst') + contacts },
        { x: 50, y: 50, svg: energyArc('M-36 -6L6 -15 -8 12 36 5', '#05edff', 4) + gleam(6, -15, 6) },
    ],
}

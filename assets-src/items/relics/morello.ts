import { grimoire } from '../rig/grimoires.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 49, y: 48, angle: -15, scale: .97 }
export const morello: ItemRig = { category: 'completed', parts: [
    { ...pose, svg: grimoire('obsidian', 'silver', 5) },
    { ...pose, svg: energyArc('M-16 -19L-4 12 9 -22M-14 -6L-4 -19 7 -7', '#17ff73', 4) },
    { svg: gleam(33, 35, 7) },
] }

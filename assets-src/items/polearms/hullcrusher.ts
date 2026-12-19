import { haft } from '../rig/polearms.ts'
import { hammer } from '../rig/impactHeads.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 43, y: 55, angle: 30, scale: .9 }
export const hullcrusher: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: haft(45, 17, 'steel', 14) + hammer(42, 'steel') },
    { ...pose, svg: gleam(-34,-30,8) + gleam(22,-34,5) },
] }

import { haft, spearEdge, spearhead } from '../rig/polearms.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 54, y: 46, angle: 45, scale: .95 }
export const shojin: ItemRig = { category: 'completed', parts: [
    { ...pose, svg: spearhead('marine') + haft(61, 9, 'marine', 11) },
    { ...pose, svg: energyArc(spearEdge, '#47ff65', 3) + gleam(-11,-24,7) },
] }

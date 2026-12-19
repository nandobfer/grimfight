import { crescent } from '../rig/blades.ts'
import { guard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

export const flickerblade: ItemRig = { category: 'artifact', parts: [
    { x: 31, y: 69, angle: 45, svg: crescent('frost', -1, 67) + crescent('frost', 1, 60) +
        handle('steel') + guard('steel', 43, 7) + core('#08fff0', 7) },
    { svg: gleam(45, 26, 8) },
] }

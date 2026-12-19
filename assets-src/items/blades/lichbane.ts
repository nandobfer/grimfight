import { forged } from '../rig/blades.ts'
import { wingGuard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const ray = forged('gold', 'M-8 0L-11 -43 0 -79 11 -43 8 0Z',
    'M-5 0L-7 -43 0 -78 5 -43 3 0Z', 'M5 0L8 -43 1 -72 11 -43 8 0Z',
    '<path d="M-5 -3L-4 -44 0 -68 4 -44 3 -3Z" fill="#fffde2" stroke="#ffff67" stroke-width="2"/>')

export const lichbane: ItemRig = { category: 'artifact', parts: [
    { x: 68, y: 65, angle: -52, scale: .89, svg: ray + handle('gold') + wingGuard('gold', 63, 36, 36) + core('#ff8200', 9) },
    { svg: gleam(37, 36, 13) },
] }

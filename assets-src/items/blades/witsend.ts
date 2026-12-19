import { forged } from '../rig/blades.ts'
import { wingGuard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const wave = forged('amethyst',
    'M-10 1C-31 -36 17 -33 -9 -68C36 -41 -5 -31 10 -2L0 6Z',
    'M-9 -2C-26 -33 18 -35 -7 -66C25 -34 -18 -29 -9 -2Z',
    'M8 -2C-6 -27 30 -40 -4 -62C20 -36 -16 -29 0 -1Z',
    '<path d="M-4 -4C-19 -28 22 -39 -4 -63C27 -39 -10 -29 2 -5Z" fill="#ed80ff"/>')

export const witsend: ItemRig = { category: 'artifact', parts: [
    { x: 35, y: 68, angle: 46, svg: wave + handle('steel') + wingGuard('amethyst', 56, 7, 17) },
    { svg: energyArc('M29 40C52 1 107 13 79 44L84 43 65 56', '#008aff', 7) + gleam(84, 23, 7) },
] }

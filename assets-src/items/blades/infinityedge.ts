import { forged } from '../rig/blades.ts'
import { wingGuard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { engraving } from '../rig/ornaments.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const facet = forged('gold',
    'M-12 0L-17 -47 -5 -77 16 -55 12 -15 5 1Z',
    'M-12 -9L-16 -47 -5 -76 -9 -46Z',
    'M-5 -70L10 -51 7 -8 -4 -5 -9 -46Z',
    `<path d="M-4 -74L15 -54 11 -22 8 -52Z" fill="#ffba18"/>
     <path d="M-4 -74L15 -54 8 -52Z" fill="#fffca1"/>` +
    engraving('M-5 -44L1 -54 6 -43 0 -35Z M-6 -29L1 -21 6 -30 M1 -21V-13', '#ffdf49', 4))

export const infinityedge: ItemRig = { category: 'completed', parts: [
    { x: 67, y: 67, angle: -43, svg: facet + handle('gold') + wingGuard('gold', 65, 16, 16) +
        '<path d="M-10 -4L0 -14 10 -4 0 10Z" fill="#26102b" stroke="#ffbd23" stroke-width="4"/>' },
    { svg: gleam(26, 26, 8) },
] }

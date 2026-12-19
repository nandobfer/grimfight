import { forged } from '../rig/blades.ts'
import { wingGuard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { engraving } from '../rig/ornaments.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const sabre = forged('obsidian',
    'M-10 0Q-4 -40 -32 -77Q5 -61 12 -31L7 -33 13 -19 9 0Z',
    'M-9 0Q-2 -41 -30 -75Q3 -42 -5 0Z',
    'M-3 -2Q4 -41 -19 -64L5 -41 10 -19 6 -4Z',
    `<path d="M-29 -74Q-1 -55 10 -34L4 -37 11 -19 8 -6Q4 -45 -29 -74Z" fill="#ff4300"/>` +
    engraving('M-13 -53L0 -46 -5 -42 M-4 -34L7 -28 -2 -23 M-4 -15L8 -11', '#ff9408', 4))

export const guinsoo: ItemRig = { category: 'completed', parts: [
    { x: 35, y: 72, angle: 55, svg: sabre + handle('gold') + wingGuard('gold', 55, 25, 5) },
    { svg: gleam(69, 46, 7) },
] }

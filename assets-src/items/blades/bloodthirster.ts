import { forged } from '../rig/blades.ts'
import { guard } from '../rig/guards.ts'
import { handle } from '../rig/handles.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const fang = forged('obsidian',
    'M-10 0L-32 -25 -15 -21 -32 -49 -14 -43 -24 -62 15 -74 23 -46 17 -17 7 0Z',
    'M-10 -6L-30 -24 -13 -19ZM-13 -23L-30 -47 -11 -40ZM-11 -44L-22 -61 14 -73 -9 -56Z',
    'M-9 -3L-11 -54 15 -73 22 -46 16 -18 6 0Z',
    `<path fill="url(#silver)" d="M-13 -19L-10 -6 -6 -26ZM-11 -40L-13 -23 -4 -47ZM-9 -56L-11 -44 14 -73Z"/>
     <path fill="#95001e" d="M-4 -8L-5 -46 14 -67 15 -40 5 -10Z"/>
     <path fill="#ff132d" d="M-3 -11L-4 -45 14 -66 6 -36Z"/>
     <path fill="#ff8061" d="M-4 -45L14 -66 -3 -36Z"/>`)

export const bloodthirster: ItemRig = { category: 'completed', parts: [
    { x: 32, y: 72, angle: 34, svg: fang + `<g transform="scale(1 .8)">${handle('silver')}</g>` + guard('silver', 67, 13) + core('#dd002f', 8) },
    { svg: gleam(36, 16, 6) },
] }

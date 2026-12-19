import { facet } from '../rig/crystals.ts'
import { vortex } from '../rig/energy.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const plate = facet('M-28 -21L-15 -40 3 -45 24 -37 6 -32 -7 -31Z',
    'M-28 -21L-15 -40 3 -45 -10 -36Z', 'M-10 -36L24 -37 6 -32 -7 -31 -28 -21Z', 'frost', '#1653dc')
const orbit = [1, .92, 1, .95].map((scale,i) => `<g transform="rotate(${90*i}) scale(${scale})">${plate}</g>`).join('')

export const bluebuff: ItemRig = {
    category: 'completed',
    parts: [
        { x: 50, y: 50, angle: 16, svg: orbit + '<circle r="23" fill="#060f63" stroke="#1575ff" stroke-width="3"/>' },
        { x: 50, y: 50, svg: vortex(19, '#00dfff') },
        { svg: gleam(33, 12, 7) },
    ],
}

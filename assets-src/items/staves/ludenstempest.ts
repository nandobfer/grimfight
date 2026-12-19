import { shaft } from '../rig/staves.ts'
import { crystalFork } from '../rig/staffHeads.ts'
import { core } from '../rig/cores.ts'
import { energyArc, gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 46, y: 50, angle: 33, scale: .88 }
export const ludenstempest: ItemRig = {
    category: 'artifact',
    parts: [
        { ...pose, svg: shaft(56, 14, 'frost', 14) },
        { ...pose, svg: crystalFork(25, 'frost') },
        { ...pose, svg: energyArc('M-21 -43L-11 -33 -14 -29 0 -29 12 -33 10 -38 20 -43', '#51efff', 1.6) +
            `<g transform="translate(0 -29)">${core('#ff60ef', 6)}</g>` + gleam(-18, -30, 7) },
    ],
}

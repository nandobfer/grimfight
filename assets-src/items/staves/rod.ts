import { shaft } from '../rig/staves.ts'
import { orbClasp } from '../rig/staffHeads.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 55, y: 45, angle: 45 }
export const rod: ItemRig = {
    category: 'component',
    parts: [
        { ...pose, svg: shaft(61, 9, 'steel', 9) },
        { ...pose, svg: orbClasp(21, 'steel') },
        { ...pose, svg: `<g transform="translate(0 -21)">${core('#cb42ff', 8)}</g>` + gleam(-11, -23, 8) },
    ],
}

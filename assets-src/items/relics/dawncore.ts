import { solarArc } from '../rig/relics.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 50, y: 50, angle: -24 }
const arc = solarArc(42, 41, 'silver')
export const dawncore: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: arc + `<g transform="rotate(180)">${arc}</g><circle r="13" fill="url(#gold)"/>` },
    { ...pose, svg: core('#ff9700', 10) + gleam(0, 0, 13) },
    { svg: gleam(21, 36, 8) },
] }

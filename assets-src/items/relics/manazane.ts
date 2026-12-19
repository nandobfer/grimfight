import { enamelSpindle } from '../rig/relics.ts'
import { jewel } from '../rig/settings.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 50, y: 50, angle: 41 }
export const manazane: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: enamelSpindle(111, 'gold') + jewel(12, 18, 'frost', 'gold') },
    { ...pose, svg: core('#00bcff', 9) },
    { svg: gleam(58, 24, 8) },
] }

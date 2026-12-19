import { pendant } from '../rig/relics.ts'
import { jewel } from '../rig/settings.ts'
import { engraving } from '../rig/ornaments.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 50, y: 50, angle: 8, scale: .94 }
const scroll = engraving('M-9 -16C-33 -13 -30 16 -20 11Q-16 6 -23 4M-23 16Q-19 29 -7 31', '#ffcf63', 3)
export const innervatinglocket: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: pendant(34, 6, 'gold') + scroll + `<g transform="scale(-1 1)">${scroll}</g>
        <g transform="translate(0 9)">${jewel(16, 23, 'amethyst', 'gold')}</g>` },
    { ...pose, svg: `<g transform="translate(0 9)">${core('#c01aff', 13)}</g>` },
    { svg: gleam(26, 36, 9) },
] }

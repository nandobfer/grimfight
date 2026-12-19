import { bow } from '../rig/bows.ts'
import { string } from '../rig/strings.ts'
import { arrow } from '../rig/arrows.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const frame = { span: 46, draw: 38 }
const sash = `<path d="M-13 -23Q-25 -36 -39 -17L-35 -28 -43 -24Q-27 -43 -13 -33Z" fill="url(#frost)" stroke="#111432" stroke-width="2"/>
    <path d="M-36 -27Q-26 -37 -15 -32L-22 -30Z" fill="#cbffff"/>`
export const giantslayer: ItemRig = { category: 'completed', parts: [
    { x: 50, y: 52, angle: 29, scale: .94, svg: string(frame) + bow({ ...frame, bend: 24, thickness: 21, material: 'gold', edge: '#fffaad', laminated: true }) + sash + arrow(frame, 'bolt', 90, 8, '#23d9ff') },
    { svg: gleam(80, 35, 6) },
] }

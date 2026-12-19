import { crossbow } from '../rig/crossbows.ts'
import { string } from '../rig/strings.ts'
import { arrow } from '../rig/arrows.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const frame = { span: 46, draw: 25 }
export const krakenslayer: ItemRig = { category: 'completed', parts: [
    { x: 50, y: 50, angle: 24, scale: .88, svg: string(frame) + crossbow(frame) + arrow(frame, 'harpoon', 77, 6, '#00e8ff') },
    { svg: gleam(59, 22, 7) },
] }

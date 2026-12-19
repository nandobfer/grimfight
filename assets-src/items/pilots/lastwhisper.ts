import { bow } from '../rig/bows.ts'
import { string } from '../rig/strings.ts'
import { arrow } from '../rig/arrows.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const frame = { span: 40, draw: 39 }
export const lastwhisper: ItemRig = { category: 'completed', parts: [
    { x: 50, y: 52, angle: -42, svg: string(frame) + bow({ ...frame, bend: 19, thickness: 13, material: 'obsidian', edge: '#b9acff', hook: 17 }) + arrow(frame, 'crescent', 92, 4, '#ab8aff') },
    { svg: gleam(23, 23, 9) },
] }

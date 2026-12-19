import { bow as limbs } from '../rig/bows.ts'
import { string } from '../rig/strings.ts'
import { arrow } from '../rig/arrows.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const frame = { span: 51, draw: 43 }
export const bow: ItemRig = { category: 'component', parts: [
    { x: 50, y: 50, angle: 45, svg: string(frame) + limbs({ ...frame, bend: 23, thickness: 9, material: 'yew', edge: '#ffdd83' }) + arrow(frame, 'leaf', 96, 4, '#ffac36') },
    { svg: gleam(80, 20, 6) },
] }

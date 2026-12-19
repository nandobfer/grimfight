import { axeWings, haft } from '../rig/polearms.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 46, y: 53, angle: 23, scale: .87 }
export const titanichydra: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: haft(49, 13, 'obsidian', 11) + axeWings(43,'steel') },
    { ...pose, svg: gleam(-37,-23,8) + gleam(0,-21,6) },
] }

import { haft } from '../rig/polearms.ts'
import { chainArc } from '../rig/chains.ts'
import { flailWeight } from '../rig/impactHeads.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const pose = { x: 32, y: 26, angle: 18 }
const chain = `<g transform="rotate(-42)">${chainArc(25,120,5,'silver')}</g>`
// Rotate about the same pivot as the last link, then extend along its tangent.
const weight = `<g transform="rotate(-42) rotate(120 0 25) translate(16 0)">${flailWeight(22,'steel')}</g>`
export const strikersflail: ItemRig = { category: 'completed', parts: [
    { ...pose, svg: haft(62, 13, 'gold', 10) + chain + weight },
    { svg: gleam(53,15,6) + gleam(56,59,8) },
] }

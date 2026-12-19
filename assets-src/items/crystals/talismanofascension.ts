import { bezel } from '../rig/mounts.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

const sun = Array.from({length: 10}, (_,i) => `<g transform="rotate(${36*i})">
    <path d="M-9 -26L0 -45 9 -26Z" fill="#dc6810" stroke="#401021" stroke-width="3"/>
    <path d="M-8 -27L0 -44 0 -28Z" fill="#fff58d"/></g>`).join('')
const relief = `<path d="M0 -22L7 -7 22 0 7 7 0 22 -7 7 -22 0 -7 -7Z" fill="url(#gold)"/>
    <path d="M0 -22V0H-22L-7 -7Z" fill="#fff394"/>`

export const talismanofascension: ItemRig = {
    category: 'artifact',
    parts: [
        { x: 50, y: 50, angle: 12, svg: sun + bezel(32, 8, 'gold', .92) + relief },
        { x: 50, y: 50, svg: core('#ff9100', 8) + gleam(-20, -20, 8) },
    ],
}

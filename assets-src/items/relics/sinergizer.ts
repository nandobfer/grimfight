import type { ItemRig } from '../rig/types.ts'
import { jewel } from '../rig/settings.ts'
import { core } from '../rig/cores.ts'
import { gleam } from '../rig/lighting.ts'

const pose = { x: 50, y: 51, angle: -12 }
const orbit = (svg: string, index: number) => `<g transform="rotate(${120 * index})">${svg}</g>`
const colors = ['#00f4ff', '#ff418c', '#acff34']
const links = colors.map((_, i) => orbit(`
    <ellipse cy="-15" rx="20" ry="24" fill="none" stroke="#29112b" stroke-width="10"/>
    <ellipse cy="-15" rx="20" ry="24" fill="none" stroke="url(#gold)" stroke-width="6"/>
    <path d="M-19 -19Q-16 -37 0 -38" fill="none" stroke="#fff7ab" stroke-width="2"/>
    <g transform="translate(0 -35)">${jewel(9, 12, 'frost', 'gold')}</g>`, i)).join('')
const beams = colors.map((color, i) => orbit(`
    <path d="M0 -31L0 -14" stroke="${color}" stroke-width="3"/>
    <g transform="translate(0 -35)">${core(color, 7)}</g>`, i)).join('')

export const sinergizer: ItemRig = { category: 'artifact', parts: [
    { ...pose, svg: links + jewel(16, 21, 'amethyst', 'gold') },
    { ...pose, svg: beams + core('#a252ff', 12) },
    { ...pose, svg: gleam(-4, -6, 9) + gleam(-4, -40, 5) },
] }

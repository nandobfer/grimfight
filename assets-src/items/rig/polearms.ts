import { forged } from './blades.ts'
import { mechanicalPlate } from './firearms.ts'
import type { Material } from './materials.ts'
import { shaft } from './staves.ts'

export function haft(length: number, diameter: number, metal: Material, socket: number) {
    const grip = length - 25
    return shaft(length, diameter, metal, socket) + `
        <path d="M-3 ${grip}v17m-1 2h8" stroke="#e49f6a" stroke-width="2.6"/>
        <path d="M-4 ${grip+2}l8 -2m-8 10 8 -2" stroke="#fff2be" stroke-width="2"/>
        <g transform="scale(${socket/10} 1)">
        <path d="M-11 -7L0 -3 11 -7 8 4 0 10 -8 4Z" fill="url(#gold)" stroke="#150e26" stroke-width="2"/>
        <path d="M-7 -3L0 0 7 -3 0 6Z" fill="#421525"/></g>`
}

export const spearEdge = 'M-5 -2Q-26 -24 1 -52Q-6 -38 5 -25Q13 -13 1 -3'
export function spearhead(metal: Material) {
    return forged(metal, 'M0 4Q-26 -17 2 -54Q-1 -37 10 -27L14 -33Q18 -9 0 4Z',
        'M-4 -2Q-26 -22 2 -54Q-14 -24 -4 -2Z', 'M0 2L-5 -30 6 -14 14 -29Q14 -8 0 2Z',
        '<path d="M-5 -3Q-19 -26 0 -50Q-9 -31 6 -21L0 -9 -6 -26Z" fill="#01df62"/><path d="M3 -3L13 -26 10 -12Z" fill="#88ff51"/>')
}

export function axeWings(span: number, metal: Material) {
    const wing = forged(metal,'M0 -21Q21 -18 27 -39Q43 -27 42 -12L37 -9 42 -8Q42 8 25 18Q29 2 0 -3Z',
        'M27 -39Q43 -27 42 -12L37 -9 42 -8Q42 8 25 18Q37 2 35 -7L29 -10 35 -15Q35 -28 27 -39Z',
        'M0 -19L26 -25 14 -13 33 -5 26 6 0 -4Z',
        '<path d="M9 -14L27 -30 21 -16 30 -10 17 -11 25 1Z" fill="#50faff"/>')
    return `<g transform="scale(${span/42} 1)">${wing}<g transform="scale(-1 1)">${wing}</g></g>` +
        mechanicalPlate('M0 -41L11 -22 7 -3 0 8 -7 -3 -11 -22Z','steel',[[0,-7]]) +
        '<path d="M0 -37L0 -11 -8 -21Z" fill="#fff9da"/><path d="M0 -30L6 -21 0 -12 -4 -21Z" fill="url(#ruby)"/>'
}

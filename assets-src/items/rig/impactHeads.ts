import { mechanicalPlate, retainingRing } from './firearms.ts'
import type { Material } from './materials.ts'

export function hammer(span: number, metal: Material) {
    return `<g transform="scale(${span/42} 1)">
        ${mechanicalPlate('M-41 -28L-33 -37H33L42 -29V-2L34 6H-32L-41 -2Z',metal,[])}
        <path d="M-41 -28L-33 -37H33L42 -29 -25 -26Z" fill="#e2fcff"/>
        <path d="M-27 -26L41 -29 37 -10 -26 -3Z" fill="#384055"/>
        <path d="M-26 -4L41 -12 41 -2 34 6H-32Z" fill="#15152a"/>
        ${mechanicalPlate('M-42 -27L-34 -33 -23 -26 -23 -1 -32 6 -42 -2 -39 -9 -42 -11Z','steel',[])}
        <path d="M-40 -26L-34 -31 -27 -26 -36 -23 -40 -15Z" fill="white"/>
        <g transform="translate(0 -15)">${retainingRing(-15,21,9,'gold')}${retainingRing(20,21,9,'gold')}</g>
        ${mechanicalPlate('M-3 -21L5 -27 16 -22 14 -8 6 -3 -3 -9Z','obsidian',[[6,-15]])}
        <path d="M-25 -28L-16 -32 -8 -29M30 -26L41 -29 39 -19M-4 2L4 -2 12 1" fill="#bbebff"/>
    </g>`
}

export function flailWeight(radius: number, metal: Material) {
    return `<g transform="scale(${radius/22})">
        ${mechanicalPlate('M-18 -7L-21 -20 -8 -16 1 -22 10 -15 21 -15 17 -4 22 7 13 10 7 22 -2 17 -15 20 -15 10 -23 3Z',metal,[])}
        <path d="M-17 -7L-7 -16 8 -14 16 1 6 15 -11 12Z" fill="url(#marine)" stroke="#11102a" stroke-width="3"/>
        <path d="M-17 -7L-7 -16 8 -14 -4 -6 -11 12Z" fill="#c9ffff"/>
        <path d="M-4 -6L16 1 6 15 -11 12Z" fill="#092345"/>
        <path d="M-4 -6L7 -3 2 6 -8 4Z" fill="url(#gold)"/>
    </g>`
}

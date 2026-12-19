import { mechanicalPlate } from './firearms.ts'
import type { Material } from './materials.ts'

export function cuff(top: number, bottom: number, length: number, shell: Material, trim: Material) {
    return mechanicalPlate(`M-${top} -5 Q0 3 ${top} -5 L${bottom} ${length} Q0 ${length+9} -${bottom} ${length}Z`,shell,[]) +
        `<path d="M-${top} -4 Q0 6 ${top} -4 M-${bottom} ${length} Q0 ${length+9} ${bottom} ${length}" stroke="url(#${trim})" stroke-width="7" fill="none"/>
        <path d="M-${top-3} 1 L-${bottom-3} ${length-4} L-${bottom-9} ${length-2}Z" fill="#fffdda" opacity=".76"/>`
}

export function plate(w: number, h: number, metal: Material) {
    return mechanicalPlate(`M-${w} 0 L-3 -7 ${w} -2 L${w-3} ${h-5} 0 ${h} -${w-2} ${h-4}Z`,metal,[]) +
        `<path d="M-${w} 0 L-3 -7 ${w} -2 -4 -3 -${w-3} 6Z" fill="#fffbc9"/>
        <path d="M0 ${h}L${w-3} ${h-5} ${w} -2Z" fill="#25072a" opacity=".56"/>`
}

export function claw(length: number, hook: number) {
    return mechanicalPlate(`M-8 1 Q-6 -${length} ${hook} -${length} Q6 -${length-9} 7 4Z`,'steel',[]) +
        `<path d="M-7 0 Q-5 -${length} ${hook} -${length} Q-1 -${length-7} -2 -5Z" fill="white"/>`
}

import { mechanicalPlate } from './firearms.ts'
import { band } from './textiles.ts'
import type { Material } from './materials.ts'

// The brow is at y=0. Positive X points toward the nose.
export function helmetShell(w: number, h: number, nose: number, lean: number, metal: Material) {
    return mechanicalPlate(`M-${w} 8 Q-${w} -${h} ${lean} -${h} Q${w} -${h} ${nose} 0
        L${nose-6} ${h} ${lean} ${h*.65} -${w} ${h*.86}Z`, metal, []) +
        `<path d="M-${w-3} 0 Q-${w-2} -${h-1} ${lean} -${h-1} Q-9 -${h-7} -13 -6Z" fill="#dbfaff"/>
        <path d="M${lean} -${h} Q${nose-8} -${h*.6} ${nose} 0 L${nose-6} ${h} ${lean} ${h*.65}Z" fill="#100722" opacity=".62"/>`
}

export function visor(length: number, gap: number, sweep: number, color: string) {
    return `<path d="M0 0 L${length} ${sweep} L${length-4} ${sweep+gap} 5 ${gap*.65}Z" fill="${color}" stroke="#09031c" stroke-width="4"/>
        <path d="M4 2 L${length-3} ${sweep+2} ${length-6} ${sweep+gap*.55}Z" fill="white"/>`
}

export function crest(h: number, w: number, hook: number, metal: Material) {
    return mechanicalPlate(`M-${w} 0 Q-${w} -${h} ${hook} -${h} Q0 -${h*.7} ${w} 4Z`,metal,[]) +
        `<path d="M-${w} 0 Q-${w} -${h} ${hook} -${h} Q-5 -${h*.7} 1 0Z" fill="#ffbe39"/>`
}

export function helmetLamella(length: number, width: number, lift: number, metal: Material) {
    const tip = `-${length} -${lift}`
    return mechanicalPlate(`M0 0 Q-12 -${width} ${tip} Q-21 ${width} -8 ${width}Z`,metal,[]) +
        `<path d="M0 0 Q-12 -${width} ${tip} L-13 2Z" fill="#edcdff"/>
         <path d="M-6 2 L${tip} Q-21 ${width} -8 ${width}Z" fill="#1b073e" opacity=".75"/>`
}

export function crownBand(span: number, depth: number, rim: number) {
    return band(span,-depth,rim,0,'gold') + band(span,depth,rim,0,'gold')
}

export function crownPoint(h: number, w: number, lean: number) {
    return mechanicalPlate(`M-${w} 0 L${lean} -${h} ${w} 0 0 6Z`,'gold',[]) +
        `<path d="M-${w} 0 L${lean} -${h} 0 -4Z" fill="#fff697"/>
         <path d="M0 -4 L${lean} -${h} ${w} 0Z" fill="#b54a06"/>`
}

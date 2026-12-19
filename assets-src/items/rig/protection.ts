import { mechanicalPlate, muzzle } from './firearms.ts'
import type { Material } from './materials.ts'

export function protectionPlate(w: number, h: number, cut: number, taper: number, metal: Material) {
    return mechanicalPlate(`M-${w} 0 Q0 ${cut*2} ${w} 0 L${taper} ${h*.7} 0 ${h} -${taper} ${h*.7}Z`,metal,[]) +
        `<path d="M0 ${cut} L${w} 0 ${taper} ${h*.7} 0 ${h}Z" fill="#11103d" opacity=".66"/>`
}

export function shieldEmblem(w: number, h: number, bevel: number) {
    return mechanicalPlate(`M0 0 L${w} 6 Q${w} ${h*.7} 0 ${h} Q-${w} ${h*.7} -${w} 6Z`,'silver',[]) +
        `<path d="M0 ${bevel} L${w-bevel} 10 Q12 ${h*.7} 0 ${h-bevel} Q-12 ${h*.7} ${bevel-w} 10Z" fill="#1033a0"/>
        <path d="M0 ${bevel} L${w-bevel} 10 Q12 ${h*.7} 0 ${h-bevel}Z" fill="#48dfff"/>`
}

export function concentricPlate(radius: number, tilt: number, rim: number, metal: Material) {
    return muzzle(radius,radius*tilt,rim,metal) +
        `<ellipse rx="${radius-rim}" ry="${radius*tilt-rim}" fill="#0b1331"/>`
}

export function crescentRim(span: number, rise: number, thickness: number) {
    return mechanicalPlate(`M-${span} -${rise} Q-24 ${thickness} ${span} -8 Q-26 31 -${span} -${rise}Z`,'silver',[]) +
        `<path d="M-${span} -${rise} Q-24 ${thickness} ${span} -8 Q-24 ${thickness+10} -${span} -${rise}Z" fill="#a2ffff"/>`
}

export function heartGem(w: number, h: number, notch: number) {
    // Scale the facets and the outline together, keeping the cleft at the requested depth.
    const y = -notch * 35 / h
    return `<g transform="scale(${w/34} ${h/35})">` +
        mechanicalPlate(`M0 ${y} C-21.08 -56 -54.4 -21 -27.2 2 L0 35 27.2 2 C54.4 -21 21.08 -56 0 ${y}Z`,'ruby',[]) +
        `<path fill="#fe1334" d="M0 ${y}L22 -23 29 -7 0 35 -25 -9 -17 -23Z"/>
        <path fill="#780325" d="M0 35L0 1 29 -7Z M0 ${y}L22 -23 0 1Z"/>
        <path fill="#ffab79" d="M-25 -9L-17 -23 0 ${y} -10 -12Z M-25 -9L0 1 0 35Z"/></g>`
}

export function guardFlap(length: number, spread: number, bend: number, tip: number) {
    return mechanicalPlate(`M0 0 Q${bend} -5 ${spread} -${length} L${spread-1} -12 ${tip} -17 18 4Z`,'silver',[]) +
        `<path d="M0 0 Q${bend} -5 ${spread} -${length} L21 -6Z" fill="#fffdd4"/>
         <path d="M2 0 L21 -6 ${tip} -17 18 4Z" fill="url(#gold)"/>`
}

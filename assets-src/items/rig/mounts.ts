import type { Material } from './materials.ts'
import { muzzle } from './firearms.ts'

export function bezel(radius: number, thickness: number, metal: Material, tilt: number) {
    return `<ellipse cy="4" rx="${radius}" ry="${radius*tilt}" fill="#80300e" stroke="#1d0923" stroke-width="3"/>` +
        muzzle(radius, radius*tilt, thickness, metal)
}

export function electrode(span: number, metal: Material) {
    return `<g transform="scale(${span/32} 1)">
        <path d="M-32 -10L-25 -33 -12 -37 -8 -45H8L12 -37 27 -31 32 -14 18 -22 0 -25 -18 -20Z" fill="url(#${metal})" stroke="#140b28" stroke-width="3"/>
        <path d="M-32 -10L-25 -33 -12 -37 -20 -29Z M-8 -43H6L-6 -33Z" fill="#fffedf"/>
        <path d="M-22 -23L0 -31 25 -26 32 -14 18 -22 0 -25Z" fill="#733219"/>
        <path d="M-13 -25L0 -29 13 -25 7 -18H-7Z" fill="url(#steel)" stroke="#071135" stroke-width="2"/>
        <path d="M-8 -21H8" stroke="#68ffff" stroke-width="4"/></g>`
}

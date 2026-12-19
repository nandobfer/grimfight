import { facet } from './crystals.ts'
import { bezel } from './mounts.ts'
import type { Material } from './materials.ts'

export function enamelSpindle(length: number, trim: Material) {
    const fin = `<path d="M0 -55L21 -25 15 -8 25 -14 17 2 0 12 -17 2 -20 -22Z" fill="url(#${trim})" stroke="#30102b" stroke-width="3"/>
        ${facet('M0 -47L12 -24 0 0 -15 -18 -10 -31Z','M0 -47L-10 -31 -15 -18 -5 -23Z','M-5 -23L0 -47 12 -24 0 -12Z','silver','#d7faff')}
        <path d="M-20 -22L-4 -11 12 -24 4 -7 -14 1Z" fill="url(#${trim})"/>`
    return `<g transform="scale(1 ${length/110})">${fin}<g transform="rotate(180)">${fin}</g></g>`
}

export function solarArc(span: number, bend: number, metal: Material) {
    return `<g transform="scale(${span/40} ${bend/41})">
        <path d="M-40 -6Q-35 -33 -10 -36L0 -45 9 -36Q32 -35 40 -7L23 -20 25 -12 0 -24 -25 -12 -22 -22Z" fill="url(#${metal})" stroke="#201129" stroke-width="3"/>
        <path d="M-40 -6Q-33 -34 -10 -36L0 -45 -7 -31 -24 -26Z" fill="#fffee0"/>
        <path d="M-25 -12L0 -30 25 -12 0 -22Z" fill="url(#gold)"/>
        <path d="M0 -41L5 -33 0 -27 -5 -33Z" fill="#ff8a15"/></g>`
}

export function pendant(radius: number, rim: number, metal: Material) {
    return `<circle cy="-36" r="10" fill="none" stroke="#201027" stroke-width="10"/>
        <circle cy="-36" r="10" fill="none" stroke="url(#${metal})" stroke-width="6"/>
        <circle cy="9" r="${radius}" fill="#351244"/>
        <g transform="translate(0 9)">${bezel(radius,rim,metal,1)}</g>`
}

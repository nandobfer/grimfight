import { energyArc } from './lighting.ts'

export function halo(color: string, radius: number, opacity: number) {
    return `<circle r="${radius}" fill="${color}" filter="url(#blur)" opacity="${opacity}"/>`
}

export function vortex(radius: number, color: string) {
    return `<g transform="scale(${radius/20})">${halo(color, 19, .15)}
        ${energyArc('M-18 12C-34 -19 11 -36 19 -7C26 17 -9 27 -12 5C-14 -10 6 -13 7 -2Q7 5 0 3', color, 4)}
        <circle r="5" fill="white"/></g>`
}

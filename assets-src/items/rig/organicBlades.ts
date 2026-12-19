import { forged } from './blades.ts'
import { thorn } from './armorDetails.ts'
import { at } from './hands.ts'
import { engraving } from './ornaments.ts'
import { band } from './textiles.ts'
import type { Material } from './materials.ts'

type Point = readonly [number, number]
type Curve = readonly [Point, Point]

// The two sides start at opposite ends of the socket and meet at the same tip.
export function fang(metal: Material, radius: number, tip: Point, outer: Curve, inner: Curve, ridge: Curve) {
    const side = (x: number, [a,b]: Curve) => `M${x} 0C${a} ${b} ${tip}`
    const back = ([a,b]: Curve, x: number) => `C${b} ${a} ${x} 0Z`
    const edge = side(radius, outer)
    const inset = ([x,y]: Point): Point => [x-6,y]
    const bevel: Curve = [inset(outer[0]), inset(outer[1])]
    return forged(metal, edge + back(inner,-radius), edge + back(bevel,radius-5),
        side(-radius,inner) + back(ridge,-radius*.22), '')
}

export function vein(path: string, color: string, width: number, opacity: number) {
    return `<g opacity="${opacity}">${engraving(path,color,width)}</g>`
}

type Barb = [x:number, y:number, angle:number, length:number, width:number, hook:number]
export function barbs(...spines: Barb[]) {
    return spines.map(([x,y,angle,h,w,bend]) => at(x,y,angle,thorn(h,w,bend))).join('')
}

export function socket(span: number, depth: number, rim: number, metal: Material) {
    return band(span,depth,rim,2,metal) +
        `<path d="M-${span} 0 Q0 ${2*depth} ${span} 0" stroke="#fff6cd" stroke-width="2" fill="none"/>`
}

export function ring(radius: number, thickness: number, tilt: number) {
    const ellipse = `ellipse rx="${radius}" ry="${radius*tilt}" fill="none"`
    return `<${ellipse} stroke="#130825" stroke-width="${thickness+5}"/>
        <${ellipse} stroke="url(#gold)" stroke-width="${thickness}"/>`
}

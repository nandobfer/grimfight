import type { Material } from './materials.ts'
import type { Draw } from './strings.ts'

interface Limb extends Draw {
    bend: number
    thickness: number
    material: Material
    edge: string
    hook?: number
    laminated?: boolean
}

// Both limbs share the grip at (0,-bend); the tip curls past the string anchor.
export function bow({ span, bend, thickness, material, edge, hook = 0, laminated }: Limb) {
    const y = -bend, t = thickness, x = span
    const top = `M0 ${y-t/2} C${x*.67} ${y-t/2} ${x*.73} ${-12+hook} ${x} 0`
    const returnCurve = `Q${x-9} ${10+hook} ${x*.55} ${y+t*1.4} L8 ${y+t/2} H0Z`
    const limb = `<path d="${top} ${returnCurve}" fill="url(#${material})" stroke="#100a20" stroke-width="3"/>
        <path d="${top}" stroke="${edge}" stroke-width="3" fill="none"/>
        ${hook ? `<path d="M${x-9} 3q16 3 9 -${hook}l-6 10 -6 -5Z" fill="url(#obsidian)" stroke="${edge}" stroke-width="2.8"/>` : ''}
        ${laminated ? `<path d="M8 ${y}Q26 ${y} ${x-3} 0L25 ${y+14} 11 ${y+9}Z" fill="#41152a"/>
        <path d="M9 ${y+5}L26 ${y+9} ${x-2} 0 22 ${y+15} 7 ${y+11}Z" fill="url(#gold)" stroke="#281127" stroke-width="2"/>` : ''}`
    return `${limb}<g transform="scale(-1 1)">${limb}</g>
        <g transform="translate(0 ${y})"><rect x="-12" y="-6" width="24" height="12" rx="3" fill="url(#leather)" stroke="#190c19" stroke-width="2"/>
        <path d="M-11 -7v14M11 -7v14" stroke="#ffc95a" stroke-width="4"/><path d="M-6 -5l-2 10M8 -5L6 5" stroke="#211126" stroke-width="3"/></g>`
}

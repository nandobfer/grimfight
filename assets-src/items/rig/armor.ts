import { mechanicalPlate } from './firearms.ts'
import type { Material } from './materials.ts'

// Half widths, measured about the sternum. The cut extends below the waist.
export function breastplate(w: number, waist: number, height: number, neck: number, cut: number, bias: number, metal: Material) {
    const h = height / 2
    return mechanicalPlate(`M-${w} -${h} Q${bias} ${2*neck-h} ${w} -${h}
        Q${w-7} -4 ${w+2} 0 L${waist} ${h} ${bias} ${h+cut} -${waist} ${h} -${w+2} 0 Q-${w-7} -6 -${w} -${h}Z`, metal, []) +
        `<path d="M${bias} ${neck-h} L${w-6} ${5-h} ${w} 0 ${waist} ${h} ${bias} ${h+cut}Z" fill="#100722" opacity=".55"/>`
}

// Right shoulder; mirror the assembly for the left side.
export function pauldron(w: number, h: number, lift: number, round: boolean, metal: Material) {
    const crown = round ? `Q${w*.8} -${lift*2} ${w} ${h}` : `L${w*.6} -${lift} ${w} ${h*.28} ${w-4} ${h}`
    return mechanicalPlate(`M0 0 ${crown} Q${w*.35} ${h*.55} 0 ${h+5}Z`, metal, []) +
        `<path d="M0 0 ${crown} Q${w*.65} 0 0 5Z" fill="#fffbe2" opacity=".72"/>
         <path d="M2 ${h} Q${w*.35} 2 ${w-4} ${h}Z" fill="#150c27" opacity=".7"/>`
}

export function collar(w: number, depth: number, rim: number, metal: Material) {
    const d = `M-${w} 0 Q0 ${depth*2} ${w} 0`
    return `<g fill="none"><path d="${d}" stroke="#10081f" stroke-width="${rim+5}"/>
        <path d="${d}" stroke="url(#${metal})" stroke-width="${rim}"/>
        <path d="${d}" transform="translate(0 ${-rim*.4})" stroke="#fff6cb" stroke-width="2"/></g>`
}

export function strap(path: string, width: number, boltY: number, trim: Material) {
    return `<g fill="none"><path d="${path}" stroke="#110919" stroke-width="${width+4}"/>
        <path d="${path}" stroke="url(#leather)" stroke-width="${width}"/>
        <path d="${path}" stroke="#fbba6a" stroke-width="2" transform="translate(${-width*.32} 0)"/></g>
        <circle cy="${boltY}" r="4" fill="url(#${trim})" stroke="#170921" stroke-width="2"/>`
}

export function paired(side: string) {
    return `<g transform="scale(-1 1)">${side}</g>${side}`
}

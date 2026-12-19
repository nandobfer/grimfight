import type { Material } from './materials.ts'

export function panel(outline: string, fill: string, lining: string) {
    return `<path d="${outline}" fill="${fill}" stroke="#10091e" stroke-linejoin="round" stroke-width="5"/>
        <path d="${lining}" fill="#100525" opacity=".72"/>`
}

// From the gathering point to the hem, with a bright ridge and a recessed valley.
export function fold(dx: number, length: number, width: number, bow: number, light: string, shade: string) {
    const x = dx/2 + bow, y = length/2
    return `<path d="M0 0 Q${x} ${y} ${dx-width} ${length} L${dx} ${length-3} Q${x+width} ${y} 0 0" fill="${light}"/>
        <path d="M0 0 Q${x+width} ${y} ${dx} ${length-3} L${dx+width} ${length}Z" fill="${shade}"/>`
}

export function hem(path: string, paint: string, width: number) {
    return `<path d="${path}" fill="none" stroke="${paint}" stroke-width="${width}" stroke-linejoin="round"/>`
}

export function hood(w: number, depth: number) {
    return panel(`M-${w+5} 9 Q-${w} -${depth} 5 -${depth} Q${w+7} -${depth-3} ${w+3} 14 L2 22Z`,
        'url(#amethyst)', `M-${w} 7 Q-8 -${depth} 7 -${depth-5} L${w} 12 0 17Z`) +
        `<path d="M-${w} 7 Q-3 -${depth+5} ${w-2} 11 L1 21Z" fill="#060316"/>` +
        hem(`M-${w} 7 Q-3 -${depth+5} ${w-2} 11`, '#eacaff', 3)
}

export function band(span: number, rise: number, thickness: number, taper: number, material: Material) {
    const edge = `M-${span} 0 Q0 ${rise*2} ${span} 0`
    return `<path d="${edge} l0 ${thickness-taper} Q0 ${rise*2+thickness} -${span} ${thickness}Z"
        fill="url(#${material})" stroke="#160a1c" stroke-width="5"/>`
}

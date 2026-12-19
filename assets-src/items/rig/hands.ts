import type { Material } from './materials.ts'

export function at(x: number, y: number, angle: number, part: string) {
    return `<g transform="translate(${x} ${y}) rotate(${angle})">${part}</g>`
}

// Wrist at (0,0); each finger starts at its metacarpal and bends at the middle joint.
export function palm(width: number, height: number, wrist: number, material: Material) {
    const w = width / 2, h = height
    return `<path d="M-${w} -${h} Q0 -${h+10} ${w} -${h} Q${w+4} -12 ${wrist} 5 L-${wrist} 5 Q-${w+5} -12 -${w} -${h}Z" fill="url(#${material})" stroke="#170b21" stroke-width="4"/>
        <path d="M-${w} -${h} Q-${w-1} -12 -${wrist} 0 L-4 -${h}" fill="#ffda99" opacity=".25"/>`
}

export function finger(length: number, radius: number, bend: number, material: Material, rim: string) {
    const r = radius, h = length/2
    const segment = `<path d="M-${r} 2 L-${r} -${h-4} Q-${r-1} -${h+4} 1 -${h+3} Q${r} -${h+3} ${r} -${h-3} L${r} 0 Q1 5 -${r} 2Z" fill="url(#${material})" stroke="#210e22" stroke-width="2.6"/>
        <path d="M-${r-1} 0 V-${h-2} Q-${r} -${h+3} ${r-2} -${h+1} L-${r-3} -${h-2}Z" fill="${rim}"/>`
    return segment + at(0,-h,bend,segment)
}

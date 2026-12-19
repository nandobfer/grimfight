import type { Material } from './materials.ts'

// The ridge separates the incident light from the darker, refracted face.
export function facet(outline: string, ridge: string, refraction: string, material: Material, tint: string) {
    return `<path d="${outline}" fill="url(#${material})" stroke="#080826" stroke-width="3" stroke-linejoin="round"/>
        <path d="${ridge}" fill="#ecffff"/><path d="${refraction}" fill="${tint}"/>`
}

export function prism(radius: number, halfHeight: number, bevel: number, material: Material) {
    const w = radius, h = halfHeight, y = h - bevel
    return facet(`M0 -${h}L${w} -${y}V${y}L0 ${h} -${w} ${y}V-${y}Z`,
        `M0 -${h}L-${w} -${y}V${y}L-3 ${2 - y}Z`,
        `M0 -${h}L${w} -${y}V${y}L0 ${h} 4 ${y}Z`, material, '#25128a') +
        `<path d="M-${w} ${y}L4 ${y-4} ${w} -${y}V${y}L0 ${h}Z" fill="#40fff7" opacity=".8"/>`
}

import { prism } from './crystals.ts'
import type { Material } from './materials.ts'

export function jewel(width: number, height: number, stone: Material, metal: Material) {
    return `<path d="M0 -${height+5}L${width+5} 0 0 ${height+5} -${width+5} 0Z" fill="url(#${metal})" stroke="#210c39" stroke-width="3"/>` +
        prism(width, height, height*.66, stone)
}

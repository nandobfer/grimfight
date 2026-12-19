import type { Material } from "./materials.ts"

export function engraving(path: string, color: string, width: number) {
    return `<g fill="none" stroke-linejoin="bevel">
        <path d="${path}" stroke="#250d25" stroke-width="${width + 3}"/>
        <path d="${path}" stroke="${color}" stroke-width="${width}"/></g>`
}
export function talon(metal: Material) {
    return `<path d="M-5 -9Q-27 -19 -10 -38L0 -49 18 -23 6 -27 0 -19 12 -14 4 -8Z" fill="url(#${metal})" stroke="#200d21" stroke-width="2.5"/>
    <path d="M-6 -15L-8 -29 0 -41 7 -30 0 -32Z" fill="#632315"/><path d="M-9 -14Q-22 -24 0 -47L-12 -26Z" fill="#fffcc1"/>
    <path d="M-5 -17L0 -29 4 -23Z" fill="#ffed68"/>`
}

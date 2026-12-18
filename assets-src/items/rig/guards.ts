import type { Material } from "./materials.ts"
export function guard(metal: Material, span: number, hook: number) {
    return `<g transform="scale(${span / 52} 1)">${[-1, 1]
        .map(
            (sign) => `<g transform="scale(${sign} 1)">
    <path d="M-2 -8Q16 -1 26 ${-hook}L21 4 5 6 0 11Z" fill="url(#${metal})" stroke="#140d22" stroke-width="2"/>
    <path d="M0 -8Q16 -1 26 ${-hook}L18 0 0 -2Z" fill="#fff5da"/></g>`,
        )
        .join("")}</g>`
}

import type { Material } from "./materials.ts"

// Local origin at the guard. The fuller follows the swept point.
export function blade(metal: Material, width: number, length: number, sweep = 0) {
    return `<g transform="scale(${width / 20} ${length / 80}) skewX(${-sweep})">
    <path d="M-10 2L-8 -59 0 -80 8 -59 10 2Z" fill="url(#${metal})" stroke="#0b0b21" stroke-width="2"/>
    <path d="M-10 0L-8 -59 0 -80 -5 -57 -6 0Z" fill="#f2ffff"/>
    <path d="M0 -78L6 -57 7 0H0Z" fill="#122345" opacity=".71"/>
    <path d="M0 -79L8 -59 10 0 6 -56Z" fill="#accbff"/>
    <path d="M-8 -41L7 -56 7 -48 -8 -32Z" fill="white" opacity=".48"/>
    ${sweep ? '<path d="M-6 0L0 -65 5 0Z" fill="#ff003b"/><path d="M-2 0L0 -55 1 0Z" fill="#fff3b2"/>' : '<path d="M-2 -7L0 -55 1 -7Z" fill="#354866"/>'}</g>`
}

import { repeat, svg } from "../shared/art.ts"

// Deterministic mineral grain in source coordinates, before the board scales the slabs.
export function grain(seed: number, size: number) {
    const noise = (n: number) => Math.abs(Math.sin(n * 34.017 + seed) * 7531) % 1
    return repeat(
        460,
        (i) =>
            `<path d="M${noise(i) * size} ${noise(i + 472) * size}l${noise(i + 971) * 3} -.35" stroke="${i % 3 ? "#070411" : "#e4cfde"}" opacity="${noise(i + 1511) * 0.13}"/>`,
    )
}

export function stone(i: number) {
    const x = 6 + ((i * 13) % 51),
        y = 8 + ((i * 7) % 45)
    const edge = `M1 6L5 1H${x}l2 2 4-2H59L63 4V${y}l-2 4 2 1V60L57 63H6L1 59Z`
    return svg(
        64,
        64,
        `<defs><linearGradient id="slab" x2=".32" y2="1"><stop stop-color="${["#464055", "#423e50", "#454253", "#494458"][i % 4]}"/><stop offset="1" stop-color="#2a2639"/></linearGradient></defs>
    <path fill="#151121" d="M0 0H64V64H0Z"/><path d="${edge}" fill="url(#slab)"/>
    <path d="M2 46V7L6 2H${x}l2 2 4-2H58M4 59L7 61H56" fill="none" stroke="#82788c" opacity=".46"/>
    <path d="M${x} 2l-3 8 4 2 -7 8 5-8 -4-3Z M62 ${y}l-10 2 -5 7 6-6Z" fill="#1b1729"/>
    <g opacity=".08" transform="rotate(${i * 41} 32 32)"><path d="M9 22L33 10 40 13 53 10 25 26 15 25ZM17 47L50 32 41 43Z" fill="#988fa0"/></g>${grain(i, 64)}`,
    )
}
export const wear = svg(
    64,
    64,
    `<g opacity=".4">${grain(76, 64)}<path d="M8 34L33 19 24 29 51 17 28 35 41 33 12 48Z" fill="#141022" opacity=".3"/></g>`,
)
export const crack = (i: number) =>
    svg(
        64,
        64,
        `<g transform="rotate(${90 * i} 32 32)" fill="none">
<path d="M1 15L10 22 17 20 23 ${26 + i} 34 32 37 41 48 48M17 20L16 14 21 8M37 41L28 47 25 54" stroke="#191629" stroke-width="1.4"/>
<path d="M2 17L10 24 17 22M36 42L29 48" stroke="#73677e"/>
<path d="M36 10h18M38 13h14M39 17v5l3-2v-4m3 1v6m3-6l2 3 -2 3m-10 3h13" stroke="#a69a94" opacity=".23"/></g>`,
    )

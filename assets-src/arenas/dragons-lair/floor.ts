import { svg, repeat } from "../shared/art.ts"

// Offline grain. Keep material independent from the run and the room seed.
export function grain(seed: number, size: number) {
    let state = seed + 51
    const sample = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
    return repeat(
        520,
        (i) =>
            `<path d="M${sample() * size} ${sample() * size}l${sample() * 4} -.6" stroke="${i % 3 ? "#090611" : "#ffe1ac"}" opacity="${sample() * 0.11}"/>`,
    )
}

export function stone(i: number) {
    const a = 3 + (i % 6),
        b = 4 + Math.floor(i / 5) * 2
    return svg(
        64,
        64,
        `<defs><radialGradient id="ash" cx="${20 + i * 3}%" cy="32%" r="75%"><stop stop-color="#39343a"/><stop offset=".65" stop-color="#29262b"/><stop offset="1" stop-color="#201b22"/></radialGradient></defs>
    <rect width="64" height="64" fill="#0f0d13"/>
    <path d="M1 ${a}L${b} 1H27L30 2 34 1H${63 - a}L63 ${b}V52L61 54V60L56 63H${a}L1 ${64 - b}Z" fill="url(#ash)"/>
    <path d="M2 30V${a}L${b} 2H27L30 3 34 2H${63 - a}L62 ${b}" fill="none" stroke="#bb9166" opacity=".21"/>
    <g transform="rotate(${i * 90} 32 32)"><path d="M0 ${a}L${b} 11 ${a + 7} 13 ${a + 12} ${18 + b} ${a + 6} 14 6 13Z" fill="#19161c"/>
    <path d="M4 55Q19 ${28 + i} 42 36L24 45Z" fill="#b68352" opacity=".055"/></g>${grain(i, 64)}`,
    )
}
export const wear = svg(
    64,
    64,
    `<defs><radialGradient id="soot"><stop stop-color="#09060b" stop-opacity=".48"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><ellipse cx="23" cy="35" rx="23" ry="20" fill="url(#soot)"/>${grain(33, 64)}`,
)
export function crack(i: number) {
    return svg(
        64,
        64,
        `<g transform="rotate(${i * 76 - 15} 32 32)">${repeat(3, (j) => `<g transform="translate(${j * 6} ${j * 3})"><path d="M8 43Q21 21 ${43 - j * 4} 13Q24 24 8 43" fill="#100e12"/><path d="M10 42Q24 24 ${43 - j * 4} 13" stroke="#d3924a" stroke-width=".8" fill="none" opacity=".38"/></g>`)}</g>`,
    )
}

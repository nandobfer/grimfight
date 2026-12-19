import { repeat, svg } from "../shared/art.ts"

export function stream(seed: number) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function stone(i: number) {
    const r = stream(97439 * i + 231)
    const a = 2 + r() * 5,
        b = 54 + r() * 6
    return svg(
        64,
        64,
        `<defs><linearGradient id="basalt" x2=".4" y2="1">
        <stop stop-color="#31344a"/><stop offset=".52" stop-color="#23263b"/><stop offset="1" stop-color="#191a2b"/></linearGradient></defs>
        <rect width="64" height="64" fill="#070813"/>
        <path d="M1 ${a}L${a} 1H${b}L63 5V58L58 63H4L1 59Z" fill="#10101f"/>
        <path d="M1 ${a}L${a} 1H${b}L63 5V57L58 61H4L1 58Z" fill="url(#basalt)"/>
        <path d="M1 51V${a}L${a} 1H${b}L62 5" fill="none" stroke="#59618a" stroke-opacity=".65"/>
        ${repeat(42, () => `<path d="M${2 + r() * 60} ${3 + r() * 55}l${r() * 19 - 10} ${-r() * 11} -${r() * 12} ${r() * 14}Z" fill="${r() < 0.5 ? "#04051b" : "#838dbc"}" opacity="${r() * 0.075}"/>`)}
        ${repeat(360, () => `<path d="M${r() * 64} ${r() * 64}l${r() * 1.6} -.4" stroke="${r() < 0.55 ? "#000" : "#b5b2ff"}" stroke-width=".55" opacity="${r() * 0.16}"/>`)}
        ${repeat(5, () => `<path transform="rotate(${90 * Math.floor(r() * 4)} 32 32)" d="M${4 + r() * 51} 1l3 ${r() * 4} 3 -2Z" fill="#101127"/>`)}`,
    )
}
export const wear = svg(64, 64, '<path d="M11 48l21 -15 -16 15M18 49l7 -5 -5 5M40 16l12 -8 -8 8" fill="#a3b9ed" opacity=".12"/>')
export function crack(i: number) {
    const vein = `M2 ${22 + i * 5}l8 -3 4 2 ${3 + i} -7 6 -1 2 -4 8 -3m-14 7l-1 -5 -4 -2`
    return svg(
        64,
        64,
        `<g transform="rotate(${i * 90} 32 32)" fill="none"><path d="${vein}" stroke="#11112a" stroke-width="2"/><path d="${vein}" stroke="#9962d2" stroke-width=".8" opacity=".7"/></g>`,
    )
}

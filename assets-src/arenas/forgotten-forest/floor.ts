import { repeat, svg } from "../shared/art.ts"

// Stable grain for the offline illustrations, independent of the room seed.
export function noise(i: number) {
    const n = 43758.54 * Math.sin(i * 78.233 + 1.77)
    return n - Math.floor(n)
}

export const leaf = (x: number, y: number, angle: number, scale: number, color: string) =>
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})"><path d="M0 0Q-2 -5 8 -5Q7 1 0 0" fill="${color}"/><path d="M-1 1L6 -4" stroke="#0c1f16" opacity=".6" stroke-width=".7"/></g>`

export function stone(id: number) {
    const n = (i: number) => noise(id * 1000 + i)
    const chip = 2 + n(1) * 7
    const moss = repeat(
        3,
        (j) => `<g transform="rotate(${90 * ((j + id) % 4)} 32 32) translate(${4 + n(j) * 35} 1)">
        ${repeat(36, (k) => `<ellipse cx="${n(40 * j + k) * 20}" cy="${n(k + 43) * n(k + id) * 5}" rx="${n(k) * 2}" ry="1" fill="${["#1a3025", "#364829", "#617039"][k % 3]}"/>`)}
    </g>`,
    )
    return svg(
        64,
        64,
        `<defs><linearGradient id="slab" x2=".4" y2="1"><stop stop-color="#354347"/><stop offset="1" stop-color="#1c272b"/></linearGradient></defs>
        <rect width="64" height="64" fill="#080f11"/>
        <path d="M1 ${chip}L5 1H58L63 5V57L59 62H7L1 59Z" fill="url(#slab)"/>
        <path d="M1 43V${chip}L5 1H58L62 5 56 3H6L3 ${chip + 1}Z" fill="#637372" opacity=".55"/>
        <path d="M2 57L8 60H56L62 54V58L59 62H6Z" fill="#111a1c"/>
        ${repeat(340, (i) => `<ellipse cx="${3 + n(i) * 58}" cy="${4 + n(400 + i) * 55}" rx="${i < 18 ? 7 * n(i) : 1.2}" ry="${i < 18 ? 4 : 0.63}" opacity="${i < 18 ? 0.045 : 0.12}" fill="${i % 3 ? "#071117" : "#819692"}"/>`)}
        <rect width="64" height="64" fill="#041413" opacity="${0.08 + 0.21 * n(6)}"/>${moss}`,
    )
}

export const wear = svg(
    64,
    64,
    `<g opacity=".54">${leaf(8, 50, 10, 0.9, "#aa7936")}${leaf(14, 54, 80, 0.65, "#748334")}${leaf(51, 8, 130, 0.55, "#a09549")}</g>`,
)

export function crack(id: number) {
    const path = `M0 18l8 2 5 -4 ${3 + id} 7 7 2 4 ${id - 5}m-11 1l-2 5 3 3`
    return svg(
        64,
        64,
        `<g transform="rotate(${id * 90} 32 32)" fill="none"><path d="${path}" transform="translate(0 1)" stroke="#455354"/><path d="${path}" stroke="#0b1517"/></g>`,
    )
}

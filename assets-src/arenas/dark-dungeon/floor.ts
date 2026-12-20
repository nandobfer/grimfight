import { basalt } from "./materials.ts"
import { repeat } from "../shared/art.ts"

export function slab(i: number, w: number, h: number) {
    const chip = 4 + (i % 7),
        seam = 18 + ((i * 23) % 68)
    const facets = repeat(14, (j) => {
        const x = 50 + 36 * Math.sin(43 * i + 27 * j),
            y = 50 + 34 * Math.cos(7 * i + j * 13)
        return `<path d="M${x} ${y}l12 -7 -3 10 -14 6 -8 -1Z" fill="${j % 2 ? "#778191" : "#06070c"}" opacity=".045"/>`
    })
    return basalt(
        w,
        h,
        i,
        `<g transform="rotate(${90 * (i % 4)} 50 50)">
        <path d="M2 ${chip}L7 2 93 1 98 7 99 94 91 98 6 99 1 93Z" fill="url(#slate)"/>
        <path d="M2 89V${chip}L7 2 92 1 85 4 10 5 5 10Z" fill="#494a50" opacity=".62"/>
        <path d="M97 13L99 94 91 98 10 99 85 95 94 90Z" fill="#111217"/>
        <path d="M${seam} 1l4 5 -3 5 7 9 -9 -8 1 -5 -5 -6Z" fill="#11141a"/>
        ${facets}</g>`,
    )
}

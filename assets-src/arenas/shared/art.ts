export const repeat = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join("")
export function svg(w: number, h: number, body: string) {
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="rock"><stop stop-color="#100c13"/><stop offset=".32" stop-color="#483139"/><stop offset=".4" stop-color="#241a26"/><stop offset=".7" stop-color="#120e17"/><stop offset="1" stop-color="#5c2723"/></linearGradient>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffac50"/><stop offset=".28" stop-color="#934022"/><stop offset=".7" stop-color="#36161c"/><stop offset="1" stop-color="#c25524"/></linearGradient>
<radialGradient id="fire"><stop stop-color="#ffbc42"/><stop offset=".22" stop-color="#ff5005"/><stop offset="1" stop-color="#d00700" stop-opacity="0"/></radialGradient>
</defs>${body}</svg>`)
}
export const fracture=(i:number)=>svg(64,64,`<g transform="rotate(${90*i} 32 32)" fill="none" stroke-linejoin="bevel" opacity=".6">
<path d="M3 39l7 -2 3 -7 6 -1 5 -6 5 2" stroke="#51464a" stroke-width="1.2"/>
<path d="M2 38l7 -2 3 -7 6 -1 5 -6 5 2m-16 5l-3 -3 1 -6" stroke="#090712" stroke-width="1.4"/></g>`)
export const dust = (i: number, hot: boolean) =>
    svg(
        44,
        74,
        repeat(13, (j) => {
            const t = (i / 16 + j * 0.618) % 1
            return `<circle cx="${22 + 15 * Math.sin(j * 42 + t * 3)}" cy="${70 - 66 * t}" r="${0.45 + (j % 3) * 0.28}" fill="${hot ? "#ff8c32" : "#eacdaa"}" opacity="${Math.sin(t * Math.PI) * (hot ? 0.9 : 0.26)}"/>`
        }),
    )

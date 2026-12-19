import { repeat, svg } from "../shared/art.ts"

const atmosphereDefs = `<defs>
 <radialGradient id="mote"><stop stop-color="#fffbe0"/><stop offset=".32" stop-color="#ffe38a"/><stop offset=".72" stop-color="#e9ae52" stop-opacity=".55"/><stop offset="1" stop-color="#d99a44" stop-opacity="0"/></radialGradient>
 <linearGradient id="vapor" x2="0" y2="1"><stop stop-color="#fffef5"/><stop offset=".4" stop-color="#f5faff"/><stop offset="1" stop-color="#96bbec"/></linearGradient>
 <linearGradient id="beam" x2="0" y2="1"><stop stop-color="#fff1b5" stop-opacity=".28"/><stop offset=".56" stop-color="#ffe7a3" stop-opacity=".12"/><stop offset="1" stop-color="#fff2c2" stop-opacity="0"/></linearGradient>
</defs>`

export function dust(frame: number) {
    return svg(
        44,
        74,
        `${atmosphereDefs}${repeat(17, (i) => {
            const t = (((frame / 16 + i * 0.6180339) % 1) + 1) % 1,
                y = 70 - 62 * t,
                x = 22 + 14 * Math.sin(i * 2.73 + t * 3.4) + 2.4 * Math.sin(t * 9.2 + i),
                r = 0.65 + ((i * 5) % 7) * 0.19,
                fade = Math.pow(Math.sin(t * Math.PI), 0.95)
            return `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})" opacity="${fade.toFixed(3)}">
                <ellipse rx="${(r * 3.1).toFixed(2)}" ry="${(r * 2.4).toFixed(2)}" fill="url(#mote)" opacity=".72"/>
                <circle r="${r.toFixed(2)}" fill="${i % 3 ? "#ffd877" : "#fff6c8"}"/>
                ${i % 4 === 0 ? `<path d="M${-r * 2.3} 0H${r * 2.3}M0 ${-r * 2.3}V${r * 2.3}" stroke="#fff3bd" stroke-width=".5" opacity="${(fade * 0.65).toFixed(2)}"/>` : ""}
            </g>`
        })}`,
    )
}

export function clouds(frame: number) {
    const travel = (frame % 16) * 2
    return svg(
        24,
        96,
        `${atmosphereDefs}<defs>
 <linearGradient id="mist"><stop stop-color="black"/><stop offset=".16" stop-color="white"/><stop offset=".84" stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient>
 <mask id="gallery"><rect width="24" height="96" fill="url(#mist)"/></mask></defs>
 <g mask="url(#gallery)">
 ${repeat(
     3,
     (i) => `<g transform="translate(${travel + (i - 1) * 32})">
 <path d="M-11 22Q-10 16 -5 17C-4 8 7 9 7 17Q12 16 14 22Z" fill="url(#vapor)"/>
 <path d="M-4 44Q-1 37 5 39C6 27 21 29 21 38Q24 37 26 43Q10 47 -4 44Z" fill="url(#vapor)"/>
 <path d="M-10 71Q-8 64 -3 65Q4 51 12 66Q17 63 19 71Z" fill="url(#vapor)"/></g>`,
 )}
 </g>`,
    )
}

export function sunbeams(frame: number) {
    const t = (frame / 16) * Math.PI * 2
    return svg(
        89,
        38.5,
        `${atmosphereDefs}<g transform="scale(.5)" opacity="${(0.62 + 0.2 * Math.cos(t)).toFixed(3)}">
 ${repeat(7, (i) => {
     const angle = (i - 3) * 11.5 + 2.8 * Math.sin(t + i * 0.36),
         length = 22 + (i % 3) * 4.5 + 2 * Math.sin(t + i * 1.1),
         width = 1.4 + (i % 2) * 0.7
     return `<path transform="translate(${i < 3 ? 32 : 146} 34) rotate(${angle.toFixed(2)})" d="M${-width} 0L${-width * 3} ${length}H${width * 3}L${width} 0Z" fill="url(#beam)"/>`
 })}
 </g>`,
    )
}

import { repeat, svg } from "../shared/art.ts"

const atmosphereDefs = `<defs>
 <radialGradient id="mote"><stop stop-color="#fffbe0"/><stop offset=".32" stop-color="#ffe38a"/><stop offset=".72" stop-color="#e9ae52" stop-opacity=".55"/><stop offset="1" stop-color="#d99a44" stop-opacity="0"/></radialGradient>
 <radialGradient id="vapor"><stop stop-color="#ffffff" stop-opacity=".9"/><stop offset=".42" stop-color="#e9f6ff" stop-opacity=".62"/><stop offset="1" stop-color="#b9d9f2" stop-opacity="0"/></radialGradient>
 <radialGradient id="vaporDim"><stop stop-color="#a8cae6" stop-opacity=".55"/><stop offset="1" stop-color="#7ea9cf" stop-opacity="0"/></radialGradient>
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
    const t = (frame / 16) * Math.PI * 2
    return svg(
        24,
        96,
        `${atmosphereDefs}<defs><clipPath id="gallery"><rect x="4" y="1.4" width="16" height="93.2"/></clipPath></defs>
 <g clip-path="url(#gallery)">
 ${repeat(6, (i) => {
     const cy = 9 + i * 15.5 + 3.6 * Math.sin(t + i * 0.8),
         envelope = Math.max(0, Math.sin((Math.PI * (1 + i)) / 7)),
         cx = 12 + 4.6 * Math.sin(t + i * 1.72) + 1.4 * Math.cos(t * 2 - i),
         rx = 7.6 + (i % 3) * 2.2,
         ry = 2.5 + (i % 2) * 1.2
     return `<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)})" opacity="${(0.5 + envelope * 0.42).toFixed(3)}">
        <ellipse cx="-2.6" cy=".7" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}" fill="url(#vaporDim)"/>
        <ellipse cx=".2" cy="-.4" rx="${(rx * 0.86).toFixed(2)}" ry="${(ry * 1.15).toFixed(2)}" fill="url(#vapor)"/>
        <ellipse cx="${(-rx * 0.26).toFixed(2)}" cy="${(-ry * 0.52).toFixed(2)}" rx="${(rx * 0.48).toFixed(2)}" ry="${(ry * 0.7).toFixed(2)}" fill="#ffffff" opacity=".58"/>
        <circle cx="${(rx * 0.24).toFixed(2)}" cy="${(-ry * 0.62).toFixed(2)}" r="${(ry * 0.58).toFixed(2)}" fill="#ffffff" opacity=".43"/>
     </g>`
 })}
 ${repeat(9, (i) => {
     const y = 5.5 + i * 10.6 + 2.1 * Math.sin(t * 1 + i * 1.3),
         x = 12 + 8.4 * Math.sin(t + i * 2.11)
     return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${0.45 + (i % 3) * 0.22}" fill="#ffffff" opacity="${0.28 + 0.2 * (0.5 + 0.5 * Math.sin(t * 2 + i))}"/>`
 })}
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

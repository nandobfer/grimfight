import { repeat, svg } from "../shared/art.ts"
import { materials } from "./architecture.ts"

export function fog(frame: number) {
    return svg(
        44,
        74,
        `<defs><radialGradient id="mist"><stop stop-color="#d7caef" stop-opacity=".24"/><stop offset="1" stop-color="#b19ede" stop-opacity="0"/></radialGradient></defs>` +
            repeat(8, (i) => {
                const t = (frame * Math.PI) / 8 + i * 3.83
                return `<ellipse cx="${22 + 6 * Math.sin(t)}" cy="${16 + 6 * i + 5 * Math.cos(t)}" rx="16" ry="${6 + 3 * Math.sin(t)}" fill="url(#mist)"/>`
            }),
    )
}

export function souls(frame: number) {
    const t = (frame * Math.PI) / 8,
        drift = 4 * Math.sin(t)
    return svg(
        24,
        96,
        `${materials}<path d="M4 0H20V96H4Z" fill="#120e21"/><path d="M5 0V96M19 0V96" stroke="#746887" stroke-width="2"/>
        <g transform="translate(12 80)"><path d="M-8 5V-7Q0-19 8-7V5Z" fill="#070913" stroke="#9585a3"/><ellipse rx="12" ry="21" cy="-7" fill="url(#ghost)" opacity="${0.79 + 0.15 * Math.cos(t)}"/>
        <path d="M0-3Q${drift * 3}-18 0-34T${drift}-69Q${-drift}-47 3-34T0-3" fill="#71ffc3" opacity=".66"/>
        ${repeat(5, (k) => {
            const u = (frame / 16 + k / 5) % 1
            return `<ellipse cx="${5 * Math.sin(u * 9 + k)}" cy="${-4 - u * 65}" rx="1" ry="2" fill="#bdffda" opacity="${Math.sin(u * Math.PI)}"/>`
        })}</g>`,
    )
}

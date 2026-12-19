import { svg, repeat } from "../shared/art.ts"
import { leaf } from "./floor.ts"

const tau = 2 * Math.PI
export function leaves(frame: number) {
    return svg(
        44,
        74,
        repeat(4, (i) => {
            const t = (frame / 16 + i * 0.274) % 1
            const wave = Math.sin(t * tau + i)
            return `<g opacity="${0.93 * Math.sin(Math.PI * t)}">${leaf(13 + i * 6 + wave * 8, 5 + t * 62, 80 * wave + 40 * i, 0.83, i % 2 ? "#d59938" : "#acbd51")}</g>`
        }),
    )
}

export function roots(frame: number) {
    // Both ends share a straight section, including the transparent margins.
    return svg(
        24,
        96,
        `<defs><radialGradient id="bug"><stop stop-color="#ffff81"/><stop offset="1" stop-color="#bbfa38" stop-opacity="0"/></radialGradient></defs>
        <path d="M11 -4V4C11 32 27 36 9 62Q2 73 11 92V100" stroke="#111d10" stroke-width="6" fill="none"/>
        <path d="M10 -4V4C10 32 26 36 8 62Q1 73 10 92V100" stroke="#667039" stroke-width="1.6" fill="none"/>
        ${repeat(5, (i) => {
            const a = tau * (frame / 16 + i * 0.397)
            const x = 10 + (i % 3) * 2 + 3 * Math.cos(a),
                y = 21 + 6 * i + (i > 2 ? 28 : 0) + 2 * Math.sin(a)
            return `<g opacity="${0.52 + 0.46 * Math.sin(a)}"><circle cx="${x}" cy="${y}" r="7" fill="url(#bug)"/><circle cx="${x}" cy="${y}" r="1.35" fill="#ffffbb"/></g>`
        })}`,
    )
}

export function sunlight(frame: number) {
    const a = (tau * frame) / 16
    return svg(
        89,
        38.5,
        `<defs><linearGradient id="shaft" x2="0" y2="1"><stop stop-color="#ffdf79" stop-opacity=".52"/><stop offset="1" stop-color="#ffb842" stop-opacity="0"/></linearGradient></defs>
        <g transform="skewX(${-19 + 3 * Math.sin(a)})" opacity="${0.76 + 0.22 * Math.cos(a)}" fill="url(#shaft)">
        <path d="M44 6H49L48 38H35ZM51 8H52L55 36H50ZM57 6H60L68 33H58Z"/></g>`,
    )
}

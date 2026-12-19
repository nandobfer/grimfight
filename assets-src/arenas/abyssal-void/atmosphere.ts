import { repeat, svg } from "../shared/art.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"
import { light } from "./architecture.ts"

const phase = (i: number) => (2 * Math.PI * i) / ATMOSPHERE_FRAMES
export function dust(i: number) {
    return svg(
        44,
        74,
        repeat(15, (j) => {
            const t = phase(i) + j * 13
            return `<circle cx="${6 + ((j * 19) % 32) + 4 * Math.cos(t)}" cy="${8 + ((j * 23) % 57) + 6 * Math.sin(t)}" r="${j % 3 === 0 ? 1 : 0.55}" fill="#f4ddff" opacity="${0.56 + 0.4 * Math.sin(t)}"/>`
        }),
    )
}
export function voidCurrent(i: number) {
    return svg(
        24,
        96,
        light +
            `<ellipse cx="12" cy="48" rx="12" ry="46" opacity=".5" fill="url(#aura)"/>` +
            repeat(4, (j) => {
                const path = repeat(
                    45,
                    (k) =>
                        `${k ? "L" : "M"}${12 + (5 + j) * Math.sin(k * 0.21 + phase(i) + j * 1.7) * Math.sin((k * Math.PI) / 44)} ${4 + 2 * k}`,
                )
                return `<path d="${path}" fill="none" stroke="${["#935aff", "#c276ff", "#9156fd", "#efc3ff"][j]}" stroke-width="${2 - j * 0.45}"/>`
            }),
    )
}
export function riftLight(i: number) {
    return svg(
        89,
        38.5,
        light +
            `<ellipse cx="${44 + Math.cos(phase(i))}" cy="19" rx="24" ry="18" fill="url(#aura)" opacity="${0.3 + 0.18 * Math.sin(phase(i))}"/>`,
    )
}

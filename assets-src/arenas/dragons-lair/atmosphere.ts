import { svg, repeat } from "../shared/art.ts"
import { ATMOSPHERE_FRAMES } from "../../../src/game/systems/Arena/ArenaTheme.ts"

const turn = Math.PI * 2
export function dust(frame: number) {
    return svg(
        44,
        74,
        repeat(5, (i) => {
            const t = (frame / ATMOSPHERE_FRAMES + i * 0.2) % 1
            return `<g transform="translate(${6 + 7 * i + 4 * Math.sin(turn * t + i)} ${69 - 63 * t})" opacity="${Math.sin(Math.PI * t) ** 2}"><circle r="4" fill="url(#fire)"/><path d="M-1 1L1 -2 1 1Z" fill="#ffcf6a"/></g>`
        }),
    )
}
export function gleam(frame: number) {
    const t = frame / ATMOSPHERE_FRAMES
    return svg(
        24,
        96,
        `<defs><radialGradient id="mist"><stop stop-color="#ddc9b3"/><stop offset="1" stop-color="#ccbbaa" stop-opacity="0"/></radialGradient></defs>` +
            repeat(9, (i) => {
                const u = (t + i / 9) % 1
                return `<ellipse cx="${11 + 5 * u * Math.sin(turn * (u + t))}" cy="${54 - u * 38}" rx="${2 + u * 7}" ry="9" fill="url(#mist)" opacity="${0.34 * Math.sin(Math.PI * u)}"/>`
            }) +
            repeat(
                3,
                (i) =>
                    `<path transform="translate(${[12, 7, 16][i]} ${[15, 31, 75][i]})" d="M-5 0L-1 -1 0 -6 1 -1 5 0 1 1 0 6 -1 1Z" fill="#fff9c8" opacity="${Math.max(0, Math.cos(turn * (t + i / 3))) ** 8}"/>`,
            ),
    )
}

import { emit, type FxLayer, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

const palette = { edge: "#034c45", jade: "#00dd93", mint: "#65ffed", heart: "#f6fff1", leaf: "#cbff46" }
export const ki: Pick<FxRigDefinition, "resolution" | "palette" | "defs" | "orientation" | "anchor"> = {
    palette,
    resolution: 2,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    defs: (
        p,
    ) => `<radialGradient id="ki"><stop stop-color="${p.heart}"/><stop offset=".33" stop-color="${p.mint}"/><stop offset=".58" stop-color="${p.jade}" stop-opacity=".75"/><stop offset="1" stop-color="${p.jade}" stop-opacity="0"/></radialGradient>
    <linearGradient id="wind"><stop stop-color="${p.jade}" stop-opacity="0"/><stop offset=".55" stop-color="${p.jade}"/><stop offset=".82" stop-color="${p.mint}"/><stop offset="1" stop-color="${p.heart}"/></linearGradient>`,
}
export const turn = Math.PI * 2
export function sparks(radius: number, size: number): FxLayer {
    return {
        id: "motes",
        draw: (t, r, p) =>
            emit({ count: 5, cycles: 1, life: 1, spread: 1 }, t, r, (age, a, b) => {
                const angle = turn * (a + t)
                const d = radius * (0.75 + 0.25 * b)
                return `<circle cx="${Math.cos(angle) * d}" cy="${Math.sin(angle) * d}" r="${size * Math.sin(age * Math.PI)}" fill="${p.leaf}"/>`
            }),
    }
}
export const core = (r: number) =>
    `<circle r="${r}" fill="url(#ki)"/><path fill="${palette.heart}" transform="scale(${r / 10})" d="M0 -7 Q.7 -.8 5 0 Q.8 .5 0 7 Q-.6 .6 -5 0 Q-.6 -.8 0 -7"/>`
const leaf = `<path d="M-5 2Q-5 -3 5 -2Q3 4 -5 2Z" fill="${palette.leaf}" stroke="${palette.edge}" stroke-width=".8"/><path d="M-6 3Q-3 0 3 -1Q-2 1 -6 3" fill="${palette.edge}"/>`

export function foliage(kind: "in" | "out" | "heal"): FxLayer {
    const healing = kind === "heal",
        opening = kind === "out"
    return {
        id: "leaf-spiral",
        draw: (t, r) =>
            emit({ count: healing ? 10 : 22, life: 1, spread: 0 }, t, r, (_, a, b, i) => {
                const angle = i * 2.4 + t * (opening ? 1 : 4),
                    radius = healing ? 16 + b * 6 : (opening ? 5 + 39 * t : 37 - 38 * t) * (0.68 + b * 0.32)
                const x = Math.cos(angle) * radius,
                    y = healing
                        ? 17 - 38 * t + 6 * Math.sin(angle)
                        : Math.sin(angle) * radius * 0.52 + (opening ? 6 - 22 * t : 16 - 30 * t) + (a - 0.5) * 12
                const size = (0.52 + b * 0.55) * (healing ? 0.68 : 1)
                return `<g transform="translate(${x} ${y}) rotate(${angle * 57 + t * 270}) scale(${size})">${i % 3 ? leaf : core(3)}</g>`
            }),
        opacity: [
            [0, 1],
            [healing ? 0.44 : 0.58, 1],
            [healing ? 0.92 : 0.86, 0],
        ],
    }
}

const windBlade = (edge: string) => `<path d="M-13 2 Q-16 -10 -2 -11 Q7 -12 12 -4 Q-6 -16 -13 2Z" fill="url(#wind)" stroke="${edge}" stroke-width=".55"/><path d="M-10 -4 Q-5 -13 10 -6 Q-5 -11 -10 -4" fill="white"/>`
export const blade = windBlade(palette.edge)
export function arcs(n: number, t: number, scale: number, edge = palette.edge) {
    return Array.from({ length: n }, (_, i) => `<g transform="rotate(${360 * (i / n + t)}) scale(${scale})">${windBlade(edge)}</g>`).join("")
}
export const ribbon = `<path d="M-30 -8 C-48 9 25 12 31 -7 C32 16 -49 10 -30 -8" fill="url(#wind)" stroke="${palette.edge}" stroke-width=".6"/><path d="M-25 4 Q11 17 30 -4 Q17 16 -25 4" fill="${palette.heart}"/>`
export const tail = `<path fill="url(#wind)" d="M-32 2 Q-20 -2 -23 -9 Q-16 -4 0 -6 L3 4 Q-16 4 -23 9 Q-18 2 -32 2"/><path fill="${palette.mint}" d="M-29 -5 Q-14 -3 1 0 Q-14 0 -29 -5"/>`

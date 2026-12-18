import { emit, type FxLayer, type FxPalette } from "../../../scripts/fx-rig/compose.ts"

type Draw = FxLayer["draw"]
export const ash = { ink: "#251923", wood: "#a25229", grain: "#ffcb76", ivory: "#fff1c4", steel: "#91b8cb", edge: "#f6ffff" }
export const gradients = (p: FxPalette) => `<linearGradient id="timber" x2="0" y2="1">
    <stop stop-color="${p.grain}"/><stop offset=".45" stop-color="${p.grain}"/><stop offset="1" stop-color="${p.wood}"/></linearGradient>`

// Local x follows the shaft. The barbs and the quill keep their silhouette through the loop.
export const shaft: Draw = (_, __, p) => `<path d="M-23 -1H2V1H-23Z" stroke="${p.ink}" stroke-width="1" fill="url(#timber)"/>
    <path d="M-14 -1v2M-12.8 -1v2M-2 -1v2" stroke="${p.wood}" stroke-width=".7"/>`

export const fletching: Draw = (t, _, p) => {
    const lift = 0.36 * Math.sin(t * 2 * Math.PI)
    return `<path d="M-22 0l-2 ${-3.5 + lift}L-18 -3L-14 0L-18 3L-24 ${3.5 + lift}Z" fill="${p.ivory}" stroke="${p.ink}" stroke-linejoin="round"/>
        <path d="M-23 0H-14L-18 3L-23 3.3L-21 1M-21 -3.1L-18 0H-19.6L-22.5 -3.3" fill="${p.wood}"/>
        <path d="M-24 0H-14" stroke="${p.grain}"/>`
}

export const broadhead: Draw = (
    t,
    _,
    p,
) => `<path d="M-1 -1.4H1L-.5 -4L8 0L-.5 4L1 1.4H-1Z" fill="${p.steel}" stroke="${p.ink}" stroke-linejoin="round"/>
    <path d="M0 -3.25L7.7 0H2Z" fill="${p.edge}"/><path d="M2 0L7.7 0L0 3.2Z" fill="#52718b"/>
    <path d="M0 -1.3V1.3M1 0H7" stroke="${p.edge}" opacity="${0.65 - 0.35 * Math.cos(t * 2 * Math.PI)}"/>`

export const slipstream: Draw = (t, _, p) => {
    const length = 11 - 3 * Math.cos(t * 4 * Math.PI)
    return `<path fill="${p.ivory}" opacity=".52" d="M-21 -1L${-23 - length} 0L-21 .75Z M-16 -2L-32 -3L-19 -1Z M-18 2L-30 3L-15 1Z"/>`
}
export const motes: Draw = (t, random, p) =>
    emit(
        { count: 7, life: 0.65, spread: 1, cycles: 2 },
        t,
        random,
        (age, a, b) =>
            `<ellipse cx="${-15 - 18 * age}" cy="${(a - 0.5) * 10}" rx="${1 + b}" ry=".45" fill="${p.ivory}" opacity="${0.7 * Math.sin(age * Math.PI)}"/>`,
    )

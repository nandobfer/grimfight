import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { nature, leaf, mirror, pollen } from "../parts/nature.ts"

export const druidMist: FxRigDefinition = {
    ...nature,
    id: "druid-mist",
    seed: 125,
    width: 100,
    height: 100,
    resolution: 0.6,
    clip: {
        count: 15,
        fps: 15,
        loop: false,
        phases: [
            ["veil", 0],
            ["reveal", 0.32],
            ["drift", 0.7],
        ],
    },
    layers: [
        {
            id: "cloud",
            opacity: [
                [0, 0.55],
                [0.2, 0.86],
                [0.78, 0],
            ],
            draw: (t, r) =>
                Array.from({ length: 15 }, (_, i) => {
                    const a = i * 2.4 + t * 3,
                        radius = 6 + t * 28
                    return `<ellipse cx="${radius * Math.cos(a)}" cy="${radius * Math.sin(a) - 4 * t}" rx="${11 + 7 * r()}" ry="${10 + 6 * r()}" fill="url(#vapor)"/>`
                }).join(""),
        },
        {
            id: "vortex",
            sx: [
                [0, 0.35],
                [0.45, 1, "out"],
            ],
            opacity: [
                [0, 0.75],
                [0.24, 1],
                [1, 0],
            ],
            draw: (t) =>
                mirror(
                    (side) =>
                        `<g transform="translate(${12 * t} ${side * 4 - 7 * t})">
            <path fill="url(#mist)" d="M-17 21C17 31 38 15 26 1C34 -10 13 -25 13 -10Q21 -17 21 -6C-8 -17 24 12 -17 21"/>
            <path fill="url(#mist)" d="M-23 9Q22 14 9 -16C1 -29 27 -32 19 -17Q16 -28 13 -20C31 5 15 24 -23 9"/>
            <path fill="#bbffcc" d="M-19 23Q31 21 27 -9Q37 20 -19 23"/></g>`,
                ),
        },
        {
            id: "leaves",
            opacity: [
                [0, 1],
                [0.6, 1],
                [1, 0],
            ],
            draw: (t) =>
                Array.from({ length: 9 }, (_, i) => {
                    const a = i * 2.4 + t * 4
                    return leaf(Math.cos(a) * (9 + 29 * t), Math.sin(a) * 19 + 12 - 32 * t, a * 57 + 100, 0.5 + (i % 3) * 0.12)
                }).join(""),
        },
        pollen(36, 60),
    ],
}

import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { spectral, glow } from "../parts/vital-drain.ts"
import { hood, skull, cinders } from "../parts/trait-effects.ts"

export const deathSkull: FxRigDefinition = {
    ...spectral,
    id: "death-skull",
    seed: 1510,
    width: 192,
    height: 192,
    resolution: 1,
    orientation: "radial",
    clip: {
        count: 6,
        fps: 15,
        loop: false,
        phases: [
            ["rise", 0],
            ["reveal", 1 / 6],
            ["glare", 0.5],
            ["ashes", 2 / 3],
        ],
    },
    defs: (p) =>
        spectral.defs(p) +
        `<linearGradient id="veil" x2="0" y2="1"><stop stop-color="#9862fe"/><stop offset=".52" stop-color="#31134e"/><stop offset="1" stop-color="#7340bf" stop-opacity=".2"/></linearGradient>
        <linearGradient id="bone" x2=".25" y2="1"><stop stop-color="#fffad8"/><stop offset=".64" stop-color="#d8b496"/><stop offset="1" stop-color="#835d82"/></linearGradient>`,
    layers: [
        {
            id: "mist",
            opacity: [
                [0, 0.25],
                [0.5, 0.74],
                [0.86, 0],
            ],
            draw: () => glow(69),
        },
        {
            id: "hood",
            y: [
                [0, 18],
                [0.5, -4],
                [0.84, -22],
            ],
            sx: [
                [0, 0.42],
                [0.34, 1, "out"],
                [0.84, 0.8],
            ],
            opacity: [
                [0, 1],
                [0.66, 1],
                [0.86, 0.1],
            ],
            draw: hood,
        },
        {
            id: "bone",
            y: [
                [0, 17],
                [0.5, -4],
                [0.84, -25],
            ],
            sx: [
                [0, 0.25],
                [0.34, 1, "out"],
                [0.5, 1.1],
                [0.84, 0.66],
            ],
            opacity: [
                [0, 0],
                [0.25, 1],
                [0.66, 1],
                [0.86, 0],
            ],
            draw: skull,
        },
        cinders(false),
    ],
}

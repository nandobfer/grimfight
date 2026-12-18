import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { arcs, flash, gradients, halo, lightning, sparks } from "../parts/lightning.ts"

export const lightninghit: FxRigDefinition = {
    id: "lightninghit",
    seed: 114,
    width: 64,
    height: 64,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: lightning,
    defs: gradients,
    clip: {
        fps: 40,
        count: 9,
        loop: false,
        phases: [
            ["ignite", 0],
            ["peak", 1 / 9],
            ["scatter", 3 / 9],
            ["fade", 6 / 9],
        ],
    },
    layers: [
        {
            id: "flare",
            sx: [
                [0, 11],
                [0.12, 22],
                [0.65, 4],
            ],
            opacity: [
                [0, 1],
                [0.65, 0],
            ],
            draw: halo,
        },
        {
            id: "arcs",
            sx: [
                [0, 0.4],
                [0.16, 1, "out"],
                [0.8, 0.72],
            ],
            opacity: [
                [0, 1],
                [0.24, 1],
                [0.76, 0],
            ],
            draw: arcs,
        },
        {
            id: "ignition",
            rotation: -28,
            sx: [
                [0, 1],
                [0.1, 1.65],
                [0.56, 0],
            ],
            draw: flash,
        },
        { id: "sparks", draw: sparks },
    ],
}

import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow, core, corona, sparks } from "../parts/fire.ts"
export const firehit: FxRigDefinition = {
    id: "firehit",
    seed: 18,
    width: 88,
    height: 88,
    resolution: 2,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: gradients,
    clip: {
        fps: 40,
        count: 12,
        loop: false,
        phases: [
            ["contact", 0],
            ["flare", 0.09],
            ["peak", 0.16],
            ["split", 0.32],
            ["embers", 0.6],
        ],
    },
    layers: [
        {
            id: "flash",
            sx: [
                [0, 27],
                [0.18, 38],
                [0.7, 0],
            ],
            opacity: [
                [0, 1],
                [0.66, 0],
            ],
            draw: glow,
        },
        {
            id: "burst",
            sx: [
                [0, 12],
                [0.18, 29, "out"],
                [0.65, 4],
            ],
            opacity: [
                [0, 1],
                [0.25, 1],
                [0.61, 0],
            ],
            draw: corona(9),
        },
        {
            id: "contact",
            sx: [
                [0, 10],
                [0.1, 13],
                [0.38, 0],
            ],
            draw: core,
        },
        { id: "shards", draw: sparks(18, 34) },
    ],
}

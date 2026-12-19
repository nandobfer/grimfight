import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow } from "../parts/fire.ts"
import { embers, talons } from "../parts/flame-slash.ts"

export const flameSlash: FxRigDefinition = {
    id: "flame-slash",
    seed: 130,
    width: 240,
    height: 88,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "right",
    palette: fire,
    defs: gradients,
    clip: {
        count: 12,
        fps: 100 / 3,
        loop: false,
        phases: [
            ["form", 0],
            ["sweep", 0.16],
            ["contact", 0.5],
            ["break", 0.6],
            ["embers", 0.82],
        ],
    },
    layers: [
        {
            id: "heat",
            draw: glow,
            sx: 110,
            sy: 35,
            opacity: [
                [0, 0.05],
                [0.5, 0.65],
                [0.83, 0],
            ],
        },
        {
            id: "claws",
            draw: talons,
            x: [
                [0, -63],
                [0.4, 0, "out"],
            ],
            sx: [
                [0, 0.24],
                [0.4, 1, "out"],
            ],
            sy: 1,
            opacity: [
                [0, 0.45],
                [0.25, 1],
                [0.5, 1],
                [0.8, 0],
            ],
        },
        {
            id: "counter",
            draw: talons,
            x: [
                [0.2, 58],
                [0.5, 0, "out"],
            ],
            sx: [
                [0.2, -0.2],
                [0.5, -1, "out"],
            ],
            sy: 1,
            opacity: [
                [0.2, 0],
                [0.5, 1],
                [0.82, 0],
            ],
        },
        {
            id: "flash",
            opacity: [
                [0.42, 0],
                [0.5, 1],
                [0.68, 0],
            ],
            draw: () =>
                '<ellipse cy="-7" rx="49" ry="19" fill="url(#heat)"/><path fill="white" d="M-78 -7L-7 -10L0 -37L5 -11L76 -7L5 -4L0 23L-6 -4Z"/>',
        },
        { id: "embers", draw: embers },
    ],
}

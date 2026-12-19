import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { nature, clawFan, pollen } from "../parts/nature.ts"

export const bearCleave: FxRigDefinition = {
    ...nature,
    id: "bear-cleave",
    seed: 128,
    width: 198,
    height: 84,
    resolution: 0.5,
    clip: {
        count: 12,
        fps: 100 / 3,
        loop: false,
        phases: [
            ["sweep", 0],
            ["cross", 0.36],
            ["splinter", 0.62],
        ],
    },
    layers: [
        {
            id: "slash",
            sx: [
                [0, 0.24],
                [0.38, 1, "out"],
            ],
            sy: 1,
            opacity: [
                [0, 0.5],
                [0.3, 1],
                [0.55, 1],
                [0.93, 0],
            ],
            draw: clawFan,
        },
        {
            id: "return",
            sx: [
                [0, 0.1],
                [0.18, 0.2],
                [0.48, 1, "out"],
            ],
            sy: -1,
            opacity: [
                [0, 0],
                [0.16, 0],
                [0.4, 1],
                [0.62, 1],
                [0.93, 0],
            ],
            draw: clawFan,
        },
        {
            id: "contact",
            opacity: [
                [0, 0],
                [0.28, 0],
                [0.48, 1],
                [0.75, 0],
            ],
            draw: () => '<ellipse rx="39" ry="26" fill="url(#dew)"/>',
        },
        pollen(50, 54),
    ],
}

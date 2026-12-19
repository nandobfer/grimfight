import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients, bubble, vapor } from "../parts/poison.ts"
import { palette, rupture } from "../parts/poison-bubble.ts"

export const poisonBubbleBurst: FxRigDefinition = {
    id: "poison-bubble-burst",
    seed: 134,
    width: 100,
    height: 100,
    resolution: 1,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette,
    defs: gradients,
    clip: {
        count: 8,
        fps: 25,
        loop: false,
        phases: [
            ["break", 0],
            ["spray", 0.15],
            ["fade", 0.55],
        ],
    },
    layers: [
        { id: "mist", draw: vapor(12) },
        {
            id: "shell",
            draw: bubble(0.1),
            sx: [
                [0, 32],
                [0.15, 24],
                [1, 30],
            ],
            opacity: [
                [0, 1],
                [0.45, 0],
            ],
        },
        {
            id: "jets",
            draw: rupture,
            opacity: [
                [0, 1],
                [0.6, 1],
                [1, 0],
            ],
        },
    ],
}

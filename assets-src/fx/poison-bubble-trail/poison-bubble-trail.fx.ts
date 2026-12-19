import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients, drop, bubble } from "../parts/poison.ts"
import { palette } from "../parts/poison-bubble.ts"

const pearl = bubble(0.6)

export const poisonBubbleTrail: FxRigDefinition = {
    id: "poison-bubble-trail",
    seed: 133,
    width: 32,
    height: 24,
    resolution: 2,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette,
    defs: gradients,
    clip: {
        count: 9,
        fps: 25,
        loop: false,
        phases: [
            ["stretch", 0],
            ["detach", 0.32],
            ["fade", 0.6],
        ],
    },
    layers: [
        {
            id: "thread",
            draw: drop(1.8),
            rotation: 90,
            sx: [
                [0, 7],
                [0.3, 5],
                [1, 0.5],
            ],
            opacity: [
                [0, 0.32],
                [0.15, 1],
                [0.6, 0.8],
                [1, 0],
            ],
        },
        {
            id: "pearl",
            draw: (t, random, p) => `<g transform="rotate(${random() * 90})">${pearl(t, random, p)}</g>`,
            x: -5,
            y: [
                [0, 1],
                [1, 7],
            ],
            sx: 2.8,
        },
    ],
}

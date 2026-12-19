import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gel, gelGradients, lip, tendrils } from "../parts/slime.ts"

export const slimeSplitSplash: FxRigDefinition = {
    id: "slime-split-splash",
    seed: 149,
    width: 144,
    height: 48,
    resolution: 2,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.875 },
    palette: gel,
    defs: gelGradients,
    clip: {
        count: 24,
        fps: 24,
        loop: false,
        phases: [
            ["rupture", 0],
            ["stretch", 4 / 24],
            ["scatter", 10 / 24],
            ["settle", 18 / 24],
        ],
    },
    layers: [
        {
            id: "left",
            draw: lip(39, 12),
            sx: -1,
            sy: 1,
            opacity: [
                [0, 0.92],
                [0.4, 0.83],
                [0.83, 0],
            ],
        },
        {
            id: "right",
            draw: lip(43, 9),
            opacity: [
                [0, 0.9],
                [0.5, 0.7],
                [0.88, 0],
            ],
        },
        { id: "west", draw: tendrils(4, 58, 28), sx: -1, sy: 1 },
        { id: "east", draw: tendrils(4, 60, 32) },
    ],
}

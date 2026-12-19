import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients } from "../parts/fire.ts"
import { blessings, mantle, tongues } from "../parts/fire-aura.ts"

export const melisandreFireAura: FxRigDefinition = {
    id: "melisandre-fire-aura",
    seed: 128,
    width: 80,
    height: 112,
    resolution: 2,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: gradients,
    clip: {
        fps: 24,
        count: 24,
        loop: true,
        phases: [
            ["rise", 0],
            ["open", 0.25],
            ["fall", 0.5],
            ["close", 0.75],
        ],
    },
    layers: [
        {
            id: "mantle",
            opacity: [
                [0, 0.85],
                [0.25, 1, "smooth"],
                [0.75, 0.72, "smooth"],
                [1, 0.85],
            ],
            draw: mantle,
        },
        { id: "flames", draw: tongues },
        { id: "embers", draw: blessings },
    ],
}

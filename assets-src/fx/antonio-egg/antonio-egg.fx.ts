import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { brood, membrane, embryo } from "../parts/antonio.ts"

export const antonioEgg: FxRigDefinition = {
    ...brood,
    id: "antonio-egg",
    width: 14,
    height: 16,
    orientation: "radial",
    clip: {
        count: 12,
        fps: 14,
        loop: true,
        phases: [
            ["swell", 0],
            ["settle", 0.5],
        ],
    },
    layers: [
        {
            id: "membrane",
            draw: membrane,
            sx: [
                [0, 0.92],
                [0.5, 1.12, "smooth"],
                [1, 0.92, "smooth"],
            ],
        },
        {
            id: "embryo",
            draw: embryo,
            opacity: [
                [0, 0.65],
                [0.5, 1],
                [1, 0.65],
            ],
        },
    ],
}

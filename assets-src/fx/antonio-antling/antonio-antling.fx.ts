import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { brood, legs, chitin } from "../parts/antonio.ts"

export const antonioAntling: FxRigDefinition = {
    ...brood,
    id: "antonio-antling",
    width: 24,
    height: 18,
    orientation: "right",
    clip: {
        count: 8,
        fps: 28,
        loop: true,
        phases: [
            ["stride", 0],
            ["return", 0.5],
        ],
    },
    layers: [
        { id: "legs", draw: legs },
        {
            id: "chitin",
            draw: chitin,
            rotation: [
                [0, -5],
                [0.5, 5],
                [1, -5],
            ],
        },
    ],
}

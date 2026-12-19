import { ki, foliage, ribbon } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const breeze: FxRigDefinition = {
    ...ki,
    id: "wind-breeze",
    width: 64,
    height: 64,
    seed: 129,
    clip: {
        fps: 15,
        count: 9,
        loop: false,
        phases: [
            ["rise", 0],
            ["fade", 0.5],
        ],
    },
    layers: [
        {
            id: "updraft",
            draw: () => ribbon,
            rotation: -10,
            sx: 0.66,
            y: [
                [0, 17],
                [1, -24],
            ],
            opacity: [
                [0, 0.46],
                [0.3, 0.9],
                [0.9, 0],
            ],
        },
        foliage("heal"),
    ],
}

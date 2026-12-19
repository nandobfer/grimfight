import { ki, core, foliage, ribbon } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const arrival: FxRigDefinition = {
    ...ki,
    id: "ki-clone-arrival",
    width: 96,
    height: 96,
    seed: 126,
    clip: {
        fps: 15,
        count: 5,
        loop: false,
        phases: [
            ["gather", 0],
            ["ignite", 0.4],
            ["settle", 0.6],
        ],
    },
    layers: [
        {
            id: "ignite",
            draw: () => core(29),
            sx: [
                [0, 0.25],
                [0.4, 1],
                [0.84, 0.15],
            ],
        },
        {
            id: "ascend",
            draw: () => ribbon,
            rotation: -14,
            y: [
                [0, 21],
                [0.8, -22],
            ],
            sx: [
                [0, 0.68],
                [0.4, 1.05],
                [0.8, 0.4],
            ],
        },
        {
            id: "curl",
            draw: () => ribbon,
            rotation: 14,
            y: [
                [0, 11],
                [0.8, -27],
            ],
            sx: [
                [0, 0.92],
                [0.8, 0.35],
            ],
        },
        foliage("in"),
    ],
}

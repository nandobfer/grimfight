import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow, core, corona, sparks } from "../parts/fire.ts"

export const fireRaySource: FxRigDefinition = {
    id: "fire-ray-source",
    seed: 1291,
    width: 52,
    height: 52,
    resolution: 2,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: gradients,
    clip: {
        count: 15,
        fps: 60,
        loop: false,
        phases: [
            ["ignite", 0],
            ["focus", 0.24],
            ["channel", 0.5],
        ],
    },
    layers: [
        {
            id: "light",
            sx: [
                [0, 15],
                [0.2, 23],
                [0.5, 17],
                [1, 10],
            ],
            draw: glow,
        },
        {
            id: "inward",
            rotation: [
                [0, 0],
                [1, 110],
            ],
            sx: [
                [0, 9],
                [0.2, 16],
                [0.48, 9],
                [1, 6],
            ],
            draw: corona(9),
        },
        { id: "embers", draw: sparks(13, 18) },
        {
            id: "jet",
            sx: [
                [0, 4],
                [0.25, 10],
                [1, 7],
            ],
            sy: [
                [0, 4],
                [0.25, 7],
                [1, 3],
            ],
            draw: core,
        },
    ],
}

import { ki, core, arcs, tail, sparks } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const razor: FxRigDefinition = {
    ...ki,
    id: "wind-razor",
    width: 48,
    height: 28,
    seed: 128,
    anchor: { x: 34 / 48, y: 0.5 },
    orientation: "right",
    clip: {
        fps: 15,
        count: 8,
        loop: true,
        phases: [
            ["charge", 0],
            ["cut", 0.25],
        ],
    },
    layers: [
        {
            id: "wake",
            draw: () => tail,
            sx: [
                [0, 0.5],
                [0.375, 1],
                [0.875, 0.8],
            ],
            sy: 0.85,
        },
        { id: "orb", draw: (t) => core(12 - t * 2) },
        { id: "scythes", draw: (t) => arcs(2, t, 0.84) },
        sparks(11.5, 1),
    ],
}

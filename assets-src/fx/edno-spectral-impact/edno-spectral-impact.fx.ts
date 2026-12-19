import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { spectral, defs, wave, shards } from "../parts/spectral.ts"

export const spectralImpact: FxRigDefinition = {
    id: "edno-spectral-impact",
    seed: 1391,
    width: 60,
    height: 68,
    resolution: 1,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette: spectral,
    defs,
    clip: {
        count: 9,
        fps: 36,
        loop: false,
        phases: [
            ["contact", 0],
            ["scatter", 0.22],
            ["fade", 0.6],
        ],
    },
    layers: [
        {
            id: "wave",
            draw: wave,
            sy: [
                [0, 0.48],
                [0.5, 1, "out"],
            ],
            opacity: [
                [0, 1],
                [0.2, 1],
                [1, 0, "smooth"],
            ],
        },
        { id: "splinters", draw: shards(false) },
    ],
}

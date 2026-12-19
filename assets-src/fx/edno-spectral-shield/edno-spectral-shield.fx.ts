import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { spectral, defs, facets, veil, jewel, shards } from "../parts/spectral.ts"

export const spectralShield: FxRigDefinition = {
    id: "edno-spectral-shield",
    seed: 139,
    width: 48,
    height: 208,
    resolution: 1,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette: spectral,
    defs,
    clip: {
        count: 16,
        fps: 16,
        loop: true,
        phases: [
            ["guard", 0],
            ["pulse", 0.5],
        ],
    },
    layers: [
        {
            id: "veil",
            draw: veil,
            opacity: [
                [0, 0.8],
                [0.5, 1, "smooth"],
                [1, 0.8, "smooth"],
            ],
        },
        { id: "facets", draw: facets },
        { id: "heart", draw: jewel },
        { id: "motes", draw: shards(true) },
    ],
}

import { ki, core, foliage, arcs } from "../parts/ki.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
export const departure: FxRigDefinition = {
    ...ki,
    id: "ki-clone-departure",
    width: 96,
    height: 96,
    seed: 127,
    clip: {
        fps: 15,
        count: 5,
        loop: false,
        phases: [
            ["burst", 0],
            ["scatter", 0.2],
        ],
    },
    layers: [
        {
            id: "rupture",
            draw: () => core(26),
            sx: [
                [0, 0.44],
                [0.2, 1],
            ],
            opacity: [
                [0, 1],
                [0.2, 1],
                [0.38, 0],
            ],
        },
        {
            id: "break",
            draw: (t) => arcs(2, t * 0.5, 1 + 2 * t),
            opacity: [
                [0, 1],
                [0.76, 0],
            ],
        },
        foliage("out"),
    ],
}

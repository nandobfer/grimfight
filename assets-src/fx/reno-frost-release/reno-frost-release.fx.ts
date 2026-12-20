import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { frost, rupture } from "../parts/reno-frost.ts"
import { glint, mist, splinters } from "../parts/ice.ts"

export const release: FxRigDefinition = {
    ...frost,
    id: "reno-frost-release",
    width: 88,
    height: 88,
    orientation: "right",
    clip: {
        count: 9,
        fps: 45,
        loop: false,
        phases: [
            ["release", 0],
            ["scatter", 3 / 9],
        ],
    },
    layers: [
        {
            id: "flash",
            sx: [[0, 20], [1 / 9, 34], [1, 27]],
            opacity: [
                [0, 1],
                [0.65, 0],
            ],
            draw: mist,
        },
        {
            id: "spray",
            sx: 0.45,
            sy: 1.2,
            opacity: [
                [0, 1],
                [0.7, 0],
            ],
            draw: rupture,
        },
        {
            id: "wave",
            x: [
                [0, 0],
                [1, 18],
            ],
            opacity: [
                [0, 1],
                [1, 0],
            ],
            draw: () => '<path fill="white" stroke="#71e7ff" d="M-12 -30Q22 0 -12 30Q13 0 -12 -30"/>',
        },
        {
            id: "star",
            sx: 1.45,
            opacity: [
                [0, 1],
                [0.55, 0],
            ],
            draw: () => glint(0, 0, 30),
        },
        { id: "chips", draw: splinters(18, 38) },
    ],
}

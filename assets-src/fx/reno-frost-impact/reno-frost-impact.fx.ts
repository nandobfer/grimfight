import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { frost, rupture } from "../parts/reno-frost.ts"
import { glint, mist, splinters } from "../parts/ice.ts"

export const impact: FxRigDefinition = {
    ...frost,
    id: "reno-frost-impact",
    width: 88,
    height: 88,
    clip: {
        count: 12,
        fps: 40,
        loop: false,
        phases: [
            ["contact", 0],
            ["fracture", 2 / 12],
            ["fade", 7 / 12],
        ],
    },
    layers: [
        {
            id: "fog",
            sx: [
                [0, 22],
                [0.6, 40, "out"],
            ],
            opacity: [
                [0, 1],
                [1, 0],
            ],
            draw: mist,
        },
        {
            id: "shatter",
            opacity: [
                [0, 1],
                [0.35, 1],
                [0.9, 0],
            ],
            draw: rupture,
        },
        {
            id: "heart",
            sx: [
                [0, 28],
                [0.5, 0],
            ],
            draw: mist,
        },
        {
            id: "flash",
            opacity: [
                [0, 1],
                [0.4, 0],
            ],
            draw: () => glint(0, 0, 35),
        },
        { id: "dust", draw: splinters(32, 39) },
    ],
}

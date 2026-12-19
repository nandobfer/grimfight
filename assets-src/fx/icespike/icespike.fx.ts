import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice, mist, splinters } from "../parts/ice.ts"

export const icespike: FxRigDefinition = {
    id: "icespike",
    seed: 1193,
    width: 96,
    height: 96,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "right",
    palette: ice,
    defs: gradients,
    clip: {
        count: 8,
        fps: 40,
        loop: false,
        phases: [
            ["rupture", 0],
            ["rise", 0.125],
            ["shatter", 0.625],
        ],
    },
    layers: [
        {
            id: "ground",
            x: -33,
            sx: 12,
            sy: 43,
            opacity: [
                [0, 1],
                [1, 0],
            ],
            draw: mist,
        },
        {
            id: "crown",
            x: -34,
            sx: [
                [0, 0.14],
                [0.38, 1, "out"],
                [0.625, 1],
                [0.875, 0.1],
            ],
            sy: 1,
            opacity: [
                [0, 1],
                [0.55, 1],
                [0.85, 0],
            ],
            draw: (t, _, p) =>
                crystal(p, 0, -9, 19, 47, 57) +
                crystal(p, 0, 9, 22, 57, 115) +
                crystal(p, 0, 0, 34, 78, 87) +
                crystal(p, 0, 6, 14, 34, 134) +
                crystal(p, 0, -7, 13, 29, 43) +
                glint(10 + 53 * t, -7, 14),
        },
        { id: "chips", draw: splinters(22, 43) },
        { id: "break", draw: (t, r, p) => splinters(16, 45)(Math.max(0, (t - 0.43) * 2), r, p) },
    ],
}

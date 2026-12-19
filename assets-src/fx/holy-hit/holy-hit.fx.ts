import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { brokenRing, gradients, halo, holy, radialSparks, rupture, streaks } from "../parts/holy.ts"

export const holyHit: FxRigDefinition = {
    id: "holy-hit",
    seed: 1173,
    width: 64,
    height: 64,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: holy,
    defs: gradients,
    clip: {
        fps: 40,
        count: 10,
        loop: false,
        phases: [
            ["contact", 0],
            ["burst", 0.1],
            ["scatter", 0.3],
            ["decay", 0.5],
            ["fade", 0.8],
        ],
    },
    layers: [
        {
            id: "halo",
            sx: [
                [0, 13],
                [0.15, 26, "out"],
                [0.7, 12],
            ],
            opacity: [
                [0, 0.9],
                [0.65, 0],
            ],
            draw: () => halo(1, 1),
        },
        {
            id: "ring",
            sx: [
                [0, 0.25],
                [0.47, 1, "out"],
            ],
            rotation: [
                [0, 0],
                [0.6, 70],
            ],
            opacity: [
                [0, 0.3],
                [0.16, 1],
                [0.53, 0],
            ],
            draw: brokenRing(16),
        },
        {
            id: "filaments",
            sx: [
                [0, 0.25],
                [0.45, 1, "out"],
            ],
            opacity: [
                [0, 0],
                [0.2, 1],
                [0.7, 0],
            ],
            draw: streaks(7),
        },
        {
            id: "burst",
            sx: [
                [0, 0.55],
                [0.16, 1, "out"],
                [0.55, 0.18],
            ],
            rotation: -12,
            opacity: [
                [0, 1],
                [0.26, 1],
                [0.57, 0],
            ],
            draw: rupture(20),
        },
        {
            id: "core",
            sx: [
                [0, 4],
                [0.1, 6],
                [0.4, 0],
            ],
            draw: (_, __, p) => `<circle r="1" fill="${p.ivory}"/>`,
        },
        { id: "motes", draw: radialSparks(16, 26, 2.4) },
        {
            id: "afterglow",
            opacity: [
                [0, 0],
                [0.38, 0.68],
                [1, 0],
            ],
            draw: () => halo(9, 9),
        },
    ],
}

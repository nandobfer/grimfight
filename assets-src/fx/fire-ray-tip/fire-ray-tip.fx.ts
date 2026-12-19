import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { fire, gradients, glow, core, corona, lick, tau } from "../parts/fire.ts"

export const fireRayTip: FxRigDefinition = {
    id: "fire-ray-tip",
    seed: 1293,
    width: 60,
    height: 60,
    resolution: 2,
    orientation: "right",
    anchor: { x: 0.5, y: 0.5 },
    palette: fire,
    defs: gradients,
    clip: {
        count: 16,
        fps: 60,
        loop: false,
        phases: [
            ["front", 0],
            ["focus", 0.65],
            ["discharge", 15 / 16],
        ],
    },
    layers: [
        {
            id: "halo",
            sx: [
                [0, 9],
                [0.875, 17],
                [15 / 16, 28],
            ],
            draw: glow,
        },
        {
            id: "barbs",
            draw: (t, r, p) =>
                Array.from(
                    { length: 7 },
                    (_, i) =>
                        `<g transform="rotate(${145 + i * 11 + r() * 7}) scale(${9 + 10 * r()} 5)">${lick(tau * t * 2 + r() * tau, i % 2 ? p.sun : p.orange)}</g>`,
                ).join(""),
        },
        {
            id: "flare",
            opacity: [
                [0, 0],
                [0.875, 0],
                [15 / 16, 1],
            ],
            sx: 19,
            draw: corona(13),
        },
        {
            id: "point",
            sx: [
                [0, 4],
                [0.875, 7],
                [15 / 16, 11],
            ],
            sy: [
                [0, 3],
                [0.875, 5],
                [15 / 16, 9],
            ],
            draw: core,
        },
        {
            id: "flash",
            opacity: [
                [0, 0],
                [0.875, 0],
                [15 / 16, 1],
            ],
            draw: () => '<path fill="white" d="M-23 0Q-3 -2 0 -23Q2 -2 18 0Q2 2 0 23Q-3 2 -23 0Z"/>',
        },
    ],
}

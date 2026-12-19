import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { filament, glint, gradients, halo, holy, sparks } from "../parts/holy.ts"

export const holyHeal: FxRigDefinition = {
    id: "holy-heal",
    width: 128,
    height: 128,
    anchor: { x: 0.5, y: 0.59 },
    resolution: 2,
    orientation: "radial",
    seed: 711,
    palette: holy,
    defs: gradients,
    clip: {
        fps: 15,
        count: 11,
        loop: false,
        phases: [
            ["dawn", 0],
            ["descent", 1 / 11],
            ["blessing", 3 / 11],
            ["ascent", 5 / 11],
            ["fade", 8 / 11],
        ],
    },
    layers: [
        {
            id: "star",
            y: [
                [0, -51],
                [0.32, -28, "out"],
            ],
            opacity: [
                [0, 1],
                [0.25, 1],
                [0.68, 0],
            ],
            draw: (t, r, p) => halo(27, 14) + glint(0, 0, 11, p),
        },
        {
            id: "shafts",
            y: -70,
            sy: [
                [0, 0.15],
                [3 / 11, 1, "smooth"],
            ],
            opacity: [
                [0, 0.4],
                [0.3, 0.94],
                [0.55, 0.62],
                [0.88, 0],
            ],
            draw: (t, r, p) =>
                `<path fill="url(#ray)" opacity=".22" d="M-29 0H29L15 102H-15Z"/>` +
                [-1, 1]
                    .map(
                        (side) =>
                            `<g transform="scale(${side} 1)"><path fill="url(#ray)" d="M16 0 H25 L15 102Z M32 10 L34 10 L20 95Z M6 0 H10 L9 62Z"/></g>`,
                    )
                    .join(""),
        },
        {
            id: "ring",
            y: 30,
            sx: [
                [0, 0.25],
                [0.35, 1, "out"],
                [0.95, 1.14],
            ],
            opacity: [
                [0, 0],
                [0.18, 0],
                [0.3, 1],
                [0.58, 0.97],
                [0.94, 0],
            ],
            draw: (t, r, p) =>
                halo(36, 12) +
                `<ellipse rx="26" ry="6" fill="none" stroke="${p.gold}" stroke-width="3"/>` +
                filament("M-26 0 a26 6 0 1 0 52 0 a26 6 0 1 0 -52 0", 1.6, p) +
                glint(21, 4, 5, p),
        },
        {
            id: "spiral",
            y: [
                [0.2, 28],
                [0.85, -22],
            ],
            opacity: [
                [0.2, 0],
                [0.45, 0.9],
                [0.85, 0],
            ],
            draw: (t, r, p) => filament("M-14 12 C-52 -2 48 0 18 -16", 1.6, p),
        },
        { id: "motes", draw: sparks(24, 68, 4.8) },
    ],
}

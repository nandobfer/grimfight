import type { FxRigDefinition, FxCurve } from "../../../scripts/fx-rig/compose.ts"
import { blade, defs, embers, palette } from "../parts/necromancy.ts"

const sweep = {
    rotation: [
        [0, -48],
        [0.32, -31, "out"],
        [1, -18],
    ],
    x: [
        [0, -10],
        [0.28, 0],
        [1, 31],
    ],
    y: [
        [0, -53],
        [0.28, -42],
        [1, -14],
    ],
    sx: [
        [0, 0.84],
        [0.22, 1],
        [0.6, 0.72],
        [1, 0.24],
    ],
    sy: [
        [0, 1],
        [0.24, 1.26],
        [0.8, 0],
    ],
    opacity: [
        [0, 1],
        [0.43, 1],
        [0.78, 0],
    ],
} satisfies Record<string, FxCurve>

export const darkSlash: FxRigDefinition = {
    id: "dark-slash",
    seed: 118,
    width: 192,
    height: 192,
    resolution: 1,
    anchor: { x: 0.5, y: 0.75 },
    orientation: "radial",
    palette,
    defs,
    clip: {
        count: 7,
        fps: 15,
        loop: false,
        phases: [
            ["contact", 0],
            ["sweep", 1 / 7],
            ["split", 3 / 7],
            ["fade", 5 / 7],
        ],
    },
    layers: [
        {
            id: "shadow",
            ...sweep,
            draw: (t) => `<g fill="${palette.void}" stroke="${palette.void}" stroke-width="9" stroke-linejoin="round">${blade(t)}</g>`,
        },
        { id: "steel", ...sweep, draw: (t) => `<g fill="url(#blade)">${blade(t)}</g>` },
        {
            id: "edge",
            ...sweep,
            draw: (t) => `<path fill="${palette.edge}" d="M-87 12 Q-13 ${-64 + 54 * t} 86 -6 Q-13 ${-47 + 46 * t} -87 12"/>`,
        },
        {
            id: "echo",
            ...sweep,
            sy: 1,
            opacity: [
                [0, 0.8],
                [0.5, 1],
                [1, 0],
            ],
            draw: (t) =>
                `<path fill="${palette.flame}" d="M-68 ${-7 - 30 * t} Q-23 ${-47 - 16 * t} 39 -28 Q-16 ${-37 - 20 * t} -68 ${-7 - 30 * t} M-57 23 Q-31 3 21 2 Q-31 8 -57 23"/>`,
        },
        {
            id: "flash",
            y: -61,
            sx: [
                [0, 1],
                [0.36, 0],
            ],
            rotation: 19,
            draw: () => `<path fill="${palette.edge}" d="M0 -35L5 -5 25 0 5 4 0 30 -4 4 -32 0 -5 -4Z"/>`,
        },
        { id: "splinters", y: -52, draw: embers(false) },
    ],
}

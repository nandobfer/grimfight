import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { crystal, glint, gradients, ice, mist, splinters } from "../parts/ice.ts"

export const coldhit: FxRigDefinition = {
    id: "coldhit",
    seed: 214,
    width: 96,
    height: 96,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: ice,
    defs: gradients,
    clip: {
        count: 4,
        fps: 15,
        loop: false,
        phases: [
            ["contact", 0],
            ["split", 0.25],
            ["scatter", 0.5],
            ["fade", 0.75],
        ],
    },
    layers: [
        {
            id: "vapor",
            sx: [
                [0, 12],
                [0.25, 30],
                [0.75, 36],
            ],
            opacity: [
                [0, 0.8],
                [0.25, 0.54],
                [0.75, 0.08],
            ],
            draw: mist,
        },
        {
            id: "fracture",
            draw: (t, r, p) =>
                Array.from({ length: 11 }, (_, i) => {
                    const a = (i * 360) / 11 + 15 * r(),
                        length = (10 + r() * 17) * (0.38 + Math.sin(t * Math.PI) * 0.58)
                    return `<g transform="rotate(${a})" opacity="${1 - t}">${crystal(p, 0, -t * 23, 5 * (1 - t), length, 0)}</g>`
                }).join(""),
        },
        { id: "chips", draw: splinters(30, 38) },
        {
            id: "flash",
            opacity: [
                [0, 1],
                [0.25, 0.85],
                [0.5, 0],
            ],
            draw: () => glint(0, 0, 20) + glint(0, 0, 9),
        },
    ],
}

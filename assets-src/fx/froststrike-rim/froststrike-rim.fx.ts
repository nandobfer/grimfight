import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { gradients, ice } from "../parts/ice.ts"

// A separate, unrotated layer. Two logical pixels of transparent padding on
// each side leave the outer face exactly 96 units from the cast point.
export const froststrikeRim: FxRigDefinition = {
    id: "froststrike-rim",
    width: 196,
    height: 196,
    resolution: 2,
    seed: 1194,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: ice,
    defs: gradients,
    clip: {
        count: 4,
        fps: 4,
        loop: false,
        phases: [
            ["form", 0],
            ["thaw", 0.5],
        ],
    },
    layers: [
        {
            id: "rim",
            opacity: [
                [0, 0.45],
                [0.25, 0.78],
                [0.75, 0.32],
            ],
            draw: (t, random, p) => {
                const edges = Array.from({ length: 4 }, (_, side) => {
                    const facets = Array.from({ length: 16 }, (_, i) => {
                        const depth = 2 + random() * 8 * (1 - t)
                        return `<path transform="translate(${12 * i - 90} 0)" fill="${i % 3 ? p.frost : p.light}" d="M-5 -95L1 ${-95 + depth} 6 -95 0 -93Z"/>`
                    })
                    return `<g transform="rotate(${side * 90})">${facets.join("")}</g>`
                })
                return `<rect x="-95.25" y="-95.25" width="190.5" height="190.5" fill="none" stroke="${p.frost}" stroke-width="1.5"/>${edges.join("")}`
            },
        },
    ],
}

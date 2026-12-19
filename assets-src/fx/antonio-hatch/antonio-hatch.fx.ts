import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { brood, shard, droplets, legs, chitin } from "../parts/antonio.ts"

export const antonioHatch: FxRigDefinition = {
    ...brood,
    id: "antonio-hatch",
    width: 38,
    height: 40,
    orientation: "radial",
    clip: {
        count: 10,
        fps: 32,
        loop: false,
        phases: [
            ["split", 0],
            ["emerge", 0.15],
            ["scatter", 0.3],
            ["fade", 0.65],
        ],
    },
    layers: [
        {
            id: "fluid",
            draw: () => '<circle r="8" fill="url(#vapor)"/><path d="M-5 0 -1 -1 0 -7 1 -1 5 0 1 1 0 6 -1 1Z" fill="#fffed4"/>',
            opacity: [
                [0, 1],
                [0.42, 0],
            ],
        },
        {
            id: "left",
            draw: shard(-1),
            opacity: [
                [0, 1],
                [0.4, 1],
                [1, 0],
            ],
        },
        {
            id: "right",
            draw: shard(1),
            opacity: [
                [0, 1],
                [0.55, 1],
                [1, 0],
            ],
        },
        {
            id: "droplets",
            draw: droplets,
            opacity: [
                [0, 1],
                [0.65, 1],
                [1, 0],
            ],
        },
        {
            id: "hatchling",
            draw: (t, random, p) => {
                const scale = 0.28 + 0.62 * Math.min(1, t * 3)
                return `<g transform="scale(${scale})">${legs(t, random, p)}${chitin(t, random, p)}</g>`
            },
            rotation: [[0, -90], [0.7, -62, "smooth"]],
            y: [[0, 0], [0.65, -8], [1, -10]],
            opacity: [[0, 0], [0.15, 1], [0.68, 1], [1, 0]],
        },
    ],
}

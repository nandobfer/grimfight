import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { brood, shard, droplets } from "../parts/antonio.ts"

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
    ],
}

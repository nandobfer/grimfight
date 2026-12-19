import { chain, halo, shards } from "../parts/silvia-chain.ts"

export const chainSource = chain("source", 40, 36, 10, [
    {
        ...halo(15),
        opacity: [
            [0, 0.8],
            [0.24, 1],
            [1, 0.22],
        ],
    },
    {
        id: "seal",
        rotation: [
            [0, -45],
            [1, 90],
        ],
        sx: [
            [0, 0.6],
            [0.25, 1],
            [1, 0.45],
        ],
        draw: (_, __, p) =>
            `<path d="M-10 0L-3 -8H3L10 0M8 3L2 9H-2L-8 3M-4 0L0 -5 4 0 0 5Z" stroke="${p.hot}" stroke-width="1.6" fill="none"/>`,
    },
    shards(18, 125),
])

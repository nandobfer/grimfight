import { chain, halo, shards } from "../parts/silvia-chain.ts"

export const chainContact = chain("contact", 60, 60, 10, [
    {
        ...halo(26),
        opacity: [
            [0, 0.8],
            [0.2, 1],
            [1, 0],
        ],
    },
    {
        id: "fracture",
        rotation: 18,
        sx: [
            [0, 0.65],
            [0.18, 1],
            [1, 0.1],
        ],
        draw: () => `<path fill="white" d="M-24 0L-5 -3 -10 -12 -2 -6 0 -26 3 -5 14 -12 6 -2 25 0 5 3 10 11 2 5 0 25 -3 5 -14 14 -6 2Z"/>`,
    },
    shards(28, 360),
])

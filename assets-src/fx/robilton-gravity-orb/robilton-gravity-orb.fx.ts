import { gravity, singularity } from "../parts/gravity.ts"
import { bloom } from "../parts/arcane.ts"
export const orb = gravity(
    "gravity-orb",
    18,
    [
        bloom(8),
        singularity(3.2),
        {
            id: "orbit",
            rotation: [
                [0, 0],
                [1, 360],
            ],
            draw: (_, random) => `<path d="M-6 1Q2 5 6 -2Q4 4 -6 1" fill="#ffcdff"/><circle cx="5" cy="-1" r="${0.8 + random() * 0.5}" fill="white"/>`,
        },
    ],
    12,
)

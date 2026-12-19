import { gravity, singularity, infall } from "../parts/gravity.ts"
import { bloom } from "../parts/arcane.ts"
export const core = gravity("neutron-core", 56, [
    bloom(27),
    infall(23, 20),
    singularity(12),
    {
        id: "poles",
        rotation: [
            [0, 0],
            [1, 360],
        ],
        draw: () => '<path fill="white" d="M-1 -12L0 -23 1 -12 5 -11 -4 -11ZM-1 12L0 23 1 12 5 11 -4 11Z"/>',
    },
])
core.resolution = 1

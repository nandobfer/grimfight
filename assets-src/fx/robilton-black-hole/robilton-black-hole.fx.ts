import { gravity, singularity, infall } from "../parts/gravity.ts"
import { bloom } from "../parts/arcane.ts"
export const hole = gravity("black-hole", 88, [
    bloom(43),
    infall(38, 28),
    { id: "lensing", draw: () => '<path fill="url(#plasma)" d="M-42 1C-19 1 -33 -30 0 -30S21 0 42 1C20 -2 22 -24 0 -24S-20 -2 -42 1"/>' },
    singularity(22),
])

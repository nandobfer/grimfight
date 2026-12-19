import { gravity } from "../parts/gravity.ts"
import { bloom, dust } from "../parts/arcane.ts"
export const trail = gravity(
    "neutron-trail",
    36,
    [
        {
            ...bloom(16, 9),
            opacity: [
                [0, 0.58],
                [0.15, 0.95],
                [1, 0],
            ],
        },
        dust(10, 14),
        { id: "slip", draw: (t) => `<path d="M-15 0Q0 ${-10 * t} 14 0Q0 5 -15 0" fill="url(#plasma)"/>` },
    ],
    8,
    false,
)
trail.orientation = "right"

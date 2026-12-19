import { gravity } from "../parts/gravity.ts"
import { bloom, dust, turn } from "../parts/arcane.ts"
export const arrow = gravity(
    "gravity-arrow",
    48,
    [
        bloom(10, 7),
        dust(13, 29, true),
        { id: "wake", draw: (t) => `<path d="M-34 0 Q-16 ${7 * Math.sin(t * turn)} -6 -2L1 0 -6 2Z" fill="url(#plasma)"/>` },
        {
            id: "shaft",
            draw: (_, __, p) =>
                `<path d="M-25 -4L-16 -1H0V1H-16L-25 4L-22 0Z" fill="${p.rim}" stroke="${p.ink}"/><path d="M-21 0H0" stroke="white"/>`,
        },
        {
            id: "head",
            draw: (_, __, p) =>
                `<path d="M-8 -6L7 0 -8 6 -4 0Z" fill="${p.hot}" stroke="${p.ink}"/><path d="M-6 -4L6 0 -4 2 0 0Z" fill="white"/>`,
        },
    ],
    12,
)
arrow.orientation = "right"
arrow.height = 28
arrow.anchor.x = 0.75

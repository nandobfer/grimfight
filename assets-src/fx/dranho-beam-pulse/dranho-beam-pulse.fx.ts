import { arcane, bloom, dust, turn } from "../parts/arcane.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const beamPulse: FxRigDefinition = {
    ...arcane("beam-pulse", 40, 1434, "#b13aff"),
    height: 20,
    anchor: { x: 0.7, y: 0.5 },
    orientation: "right",
    layers: [
        bloom(10, 8),
        {
            id: "wake",
            draw: (t) =>
                [-1, 1]
                    .map(
                        (sign) =>
                            `<path transform="scale(1 ${sign})" fill="url(#stream)" d="M-25 0 Q-11 ${-7 + 2 * Math.sin(turn * t)} 1 -2 L-5 -7 Q5 -4 9 0Z"/>`
                    )
                    .join(""),
        },
        {
            id: "lance",
            sy: [
                [0, 0.6],
                [0.5, 1],
                [1, 0.6],
            ],
            draw: () => `<path fill="#fff5ff" d="M-21 0 -1 -1.6 -4 -5 9 0 -4 5 -1 1.6Z"/>`,
        },
        dust(9, 24, true),
    ],
}

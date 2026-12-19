import { arcane, bloom, dust, turn } from "../parts/arcane.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const beamReceiver: FxRigDefinition = {
    ...arcane("beam-receiver", 32, 1435, "#bf4bff"),
    layers: [
        bloom(12),
        {
            id: "fracture",
            draw: (t, random) =>
                Array.from({ length: 7 }, (_, i) => {
                    const length = 9 + 3 * Math.sin(turn * t + i)
                    return `<path transform="rotate(${i * 51 + random() * 25})" d="M0 0 6 -2 5 0 ${length} -1 3 2 4 .4Z" fill="url(#stream)"/>`
                }).join(""),
        },
        {
            id: "flash",
            sx: [
                [0, 0.65],
                [0.5, 1],
                [1, 0.65],
            ],
            draw: () => `<path fill="#fff" d="M0 -8 1 -1 8 0 1 1 0 8 -1 1 -8 0 -1 -1Z"/>`,
        },
        dust(10, 13),
    ],
}

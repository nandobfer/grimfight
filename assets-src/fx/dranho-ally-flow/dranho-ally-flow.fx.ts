import { arcane, bloom, dust, turn } from "../parts/arcane.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const allyFlow: FxRigDefinition = {
    ...arcane("ally-flow", 24, 1431, "#54cdff"),
    height: 14,
    anchor: { x: 0.7, y: 0.5 },
    orientation: "right",
    layers: [
        bloom(6, 5),
        { id: "silk", draw: (t) => `<path fill="url(#stream)" d="M-15 0 Q-8 ${3 * Math.sin(turn * t)} 0 -1.8V1.8Z"/>` },
        {
            id: "crystal",
            sy: [
                [0, 0.7],
                [0.5, 1],
                [1, 0.7],
            ],
            draw: () =>
                `<path fill="#79daff" stroke="#525ab6" stroke-width=".6" d="M-6 0 -1 -3 5 0 -1 3Z"/><path fill="#fff" d="M-6 0 -1 -2.6 5 0 -1 .8Z"/><path fill="#bd9bff" d="M-1 .8 5 0 -1 3Z"/>`,
        },
        dust(5, 14, true),
    ],
}

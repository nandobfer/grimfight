import { arcane, dust, turn } from "../parts/arcane.ts"
import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"

export const arcaneCore: FxRigDefinition = {
    ...arcane("arcane-core", 42, 1432, "#8262ff"),
    clip: { count: 24, fps: 18, loop: true, phases: [["source", 0]] },
    layers: [
        {
            id: "iris",
            draw: (t) => `<circle r="${11 + Math.sin(turn * t)}" stroke="#7848ed" stroke-width="6" opacity=".29" fill="none"/>`,
        },
        {
            id: "seal",
            rotation: [
                [0, 0],
                [1, 120],
            ],
            draw: () =>
                [0, 120, 240]
                    .map(
                        (a) =>
                            `<g transform="rotate(${a})"><path d="M-10 -11 A15 15 0 0 1 10 -11" stroke="#91eaff" stroke-width="1.4" fill="none"/><path fill="#eaffff" stroke="#5731af" stroke-width=".6" d="M0 -18 3 -15 0 -10 -3 -15Z"/></g>`
                    )
                    .join(""),
        },
        {
            id: "inner",
            rotation: [
                [0, 0],
                [1, -180],
            ],
            draw: () =>
                `<path fill="none" stroke="#f5ccff" stroke-width="1.6" d="M-10 1 A10 10 0 0 1 8 -6 M10 -1 A10 10 0 0 1 -8 6"/>`,
        },
        dust(10, 17),
    ],
}

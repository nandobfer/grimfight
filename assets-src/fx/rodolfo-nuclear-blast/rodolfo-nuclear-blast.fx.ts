import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { core, corona, glow, shockwave, smoke, sparks } from "../parts/fire.ts"
import { nuclear, fade, violet } from "../parts/rodolfo.ts"
export const blast: FxRigDefinition = {
    ...nuclear,
    id: "rodolfo-nuclear-blast",
    width: 192,
    height: 192,
    clip: {
        count: 13,
        fps: 65,
        loop: false,
        phases: [
            ["blast", 0],
            ["ash", 0.62],
        ],
    },
    layers: [
        { id: "halo", sx: 94, opacity: fade, draw: glow },
        {
            id: "shock",
            sx: [
                [0, 21],
                [1, 80, "out"],
            ],
            opacity: [
                [0, 1],
                [1, 0],
            ],
            draw: shockwave(violet.gold, violet.sun),
        },
        { id: "smoke", opacity: fade, draw: smoke({ count: 26, life: 0.75, spread: 0.25 }) },
        {
            id: "fire",
            sx: [
                [0, 43],
                [0.36, 76],
                [1, 49],
            ],
            opacity: fade,
            draw: corona(21),
        },
        {
            id: "sun",
            sx: [
                [0, 42],
                [0.4, 30],
                [1, 0],
            ],
            draw: core,
        },
        {
            id: "flare",
            sx: [
                [0, 70],
                [0.32, 0],
            ],
            sy: [
                [0, 9],
                [0.32, 0],
            ],
            draw: core,
        },
        { id: "sparks", draw: sparks(55, 84) },
    ],
}

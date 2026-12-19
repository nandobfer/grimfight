import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { core, corona, glow, sparks } from "../parts/fire.ts"
import { nuclear } from "../parts/rodolfo.ts"
const motes = sparks(34, 45)
export const ignition: FxRigDefinition = {
    ...nuclear,
    id: "rodolfo-nuclear-ignition",
    width: 112,
    height: 112,
    clip: { count: 14, fps: 35, loop: false, phases: [["charge", 0]] },
    layers: [
        {
            id: "halo",
            sx: [
                [0, 26],
                [1, 52],
            ],
            opacity: [
                [0, 0.44],
                [1, 1],
            ],
            draw: glow,
        },
        {
            id: "infall",
            rotation: [
                [0, 0],
                [1, 100],
            ],
            draw: (t, r, p) => motes(0.82 * (1 - t), r, p),
        },
        {
            id: "plasma",
            rotation: [
                [0, 0],
                [1, -140],
            ],
            sx: [
                [0, 31],
                [1, 12],
            ],
            draw: corona(10),
        },
        {
            id: "fusion",
            sx: [
                [0, 5],
                [0.76, 13],
                [1, 6],
            ],
            draw: core,
        },
    ],
}

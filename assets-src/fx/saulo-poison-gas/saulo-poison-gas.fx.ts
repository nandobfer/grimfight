import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { SAULO_GAS_RADIUS } from "../../../src/game/creature/classes/SauloPoisonGas.ts"
import { SAULO_GAS_ATLAS_SPAN } from "../../../src/game/fx/SauloPoisonGasGeometry.ts"
import { gasBase, gasBubbles, gasDefs, gasLobes, gasMotes, gasWisps, poison } from "../parts/poison-gas.ts"

/**
 * Ground-hugging poison gas emitted by Saulo's trail. Radial, centered on the contaminated
 * circle of the gameplay radius; the runtime border marks the exact union of active clouds.
 */
export const sauloPoisonGas: FxRigDefinition = {
    id: "saulo-poison-gas",
    seed: 134,
    width: SAULO_GAS_ATLAS_SPAN,
    height: SAULO_GAS_ATLAS_SPAN,
    resolution: 1,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: poison,
    defs: gasDefs,
    clip: {
        count: 20,
        fps: 20,
        loop: false,
        phases: [
            ["emission", 0],
            ["expansion", 0.08],
            ["hold", 0.28],
            ["dissipation", 0.78],
        ],
    },
    layers: [
        {
            id: "pool",
            sx: [
                [0, 0.68],
                [0.13, 1, "out"],
                [0.3, 1],
                [0.82, 1],
                [1, 0.99],
            ],
            opacity: [
                [0, 0.64],
                [0.08, 0.88],
                [0.28, 0.84],
                [0.78, 0.74],
                [0.94, 0.19],
                [1, 0.06, "smooth"],
            ],
            draw: gasBase(SAULO_GAS_RADIUS),
        },
        {
            id: "lobes",
            sx: [
                [0, 0.72],
                [0.12, 0.9, "out"],
                [0.3, 1],
                [0.8, 1.015],
                [1, 0.98],
            ],
            rotation: [
                [0, -10],
                [0.5, 4],
                [1, 18],
            ],
            opacity: [
                [0, 0.74],
                [0.14, 0.96],
                [0.34, 1],
                [0.8, 0.88],
                [1, 0.06, "smooth"],
            ],
            draw: gasLobes(7, SAULO_GAS_RADIUS),
        },
        {
            id: "wisps",
            opacity: [
                [0, 0.25],
                [0.1, 0.78],
                [0.32, 0.9],
                [0.78, 0.76],
                [1, 0.04, "smooth"],
            ],
            draw: gasWisps(9, SAULO_GAS_RADIUS),
        },
        {
            id: "bubbles",
            opacity: [
                [0, 0.45],
                [0.1, 0.95],
                [0.7, 0.9],
                [0.92, 0.38],
                [1, 0.04],
            ],
            draw: gasBubbles(11, SAULO_GAS_RADIUS),
        },
        {
            id: "motes",
            opacity: [
                [0, 0.6],
                [0.1, 1],
                [0.62, 0.86],
                [0.9, 0.3],
                [1, 0],
            ],
            draw: gasMotes(18, SAULO_GAS_RADIUS),
        },
    ],
}

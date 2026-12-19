import { emit, type FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { blood, drop, gradients, stain } from "../parts/physical-impact.ts"

export const bloodPool: FxRigDefinition = {
    id: "blood-pool",
    seed: 152,
    width: 96,
    height: 66,
    resolution: 2,
    orientation: "radial",
    anchor: { x: 0.5, y: 0.5 },
    palette: blood,
    defs: gradients,
    clip: {
        count: 12,
        fps: 16,
        loop: false,
        phases: [
            ["spread", 0],
            ["settle", 0.65],
        ],
    },
    layers: [
        { id: "stain", draw: stain },
        {
            id: "satellites",
            draw: (t, r, p) =>
                emit({ count: 17, life: 2, spread: 0.52 }, t, r, (age, a, b) => {
                    const angle = a * 2 * Math.PI,
                        radius = 29 + 11 * b
                    return drop(radius * Math.cos(angle), radius * 0.68 * Math.sin(angle), (0.28 + 0.5 * b) * Math.min(1, age * 9), a * 360, p)
                }),
        },
    ],
}

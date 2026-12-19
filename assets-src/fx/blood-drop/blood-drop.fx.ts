import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { blood, drop, gradients, variants } from "../parts/physical-impact.ts"

export const bloodDrop: FxRigDefinition = {
    ...variants,
    id: "blood-drop",
    seed: 150,
    palette: blood,
    defs: gradients,
    layers: [
        {
            id: "tear",
            draw: (t, r, p) => drop(1, 0, 1.1 + 0.27 * Math.cos(t * 6.28), r() * 20 - 10, p),
        },
        {
            id: "split",
            draw: (t, r, p) => drop(-5, 3 * Math.cos(t * 6.28), 0.35 + r() * 0.2, t * 90 - 45, p),
        },
    ],
}

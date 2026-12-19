import type { FxRigDefinition } from "../../../scripts/fx-rig/compose.ts"
import { shadow, smokeDefs, smokeLayers } from "../parts/shadow-smoke.ts"

export const shadowArrival: FxRigDefinition = {
    id: "shadow-step-arrival",
    seed: 137,
    width: 112,
    height: 88,
    resolution: 2,
    anchor: { x: 0.5, y: 0.5 },
    orientation: "radial",
    palette: shadow,
    defs: smokeDefs,
    clip: {
        count: 10,
        fps: 40,
        loop: false,
        phases: [
            ["open", 0],
            ["fade", 0.4],
        ],
    },
    layers: smokeLayers(false),
}
